import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;

  // Derive a deterministic runtime-scoped secret so serverless instances verify tokens consistently.
  const seedParts = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.VERCEL_PROJECT_ID,
    process.env.VERCEL_DEPLOYMENT_ID,
    process.env.APPLET_ID,
  ].filter(Boolean);

  if (seedParts.length > 0) {
    return crypto
      .createHmac('sha256', 'medilens-session-key-v1')
      .update(seedParts.join('|'))
      .digest('hex');
  }

  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();
export const SESSION_COOKIE_NAME = 'medilens_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthenticatedUser {
  id: string;
  email: string;
  isGuest: boolean;
  createdAt: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  issuedToken?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashRecoveryCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

export function generateRecoveryCode(): string {
  const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

interface TokenPayload {
  uid: string;
  email?: string;
  isGuest?: boolean;
  exp: number;
}

export function signSessionToken(
  userId: string,
  meta?: { email?: string; isGuest?: boolean }
): string {
  const payload: TokenPayload = {
    uid: userId,
    email: meta?.email,
    isGuest: meta?.isGuest,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    if (k) result[k] = decodeURIComponent(v);
  }
  return result;
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAgeSec = Math.floor(TOKEN_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    'SameSite=None',
    'Secure',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=None',
    'Secure',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function requireCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'MediLens';
  const hasBearer =
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ');
  if (!hasCustomHeader && !hasBearer) {
    res.status(403).json({ error: 'Missing required security request header.' });
    return;
  }
  next();
}

function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function findOrHydrateUserFromPayload(payload: TokenPayload): AuthenticatedUser | null {
  let row = db
    .prepare('SELECT id, email, is_guest, created_at FROM users WHERE id = ?')
    .get(payload.uid) as
    | { id: string; email: string; is_guest: number; created_at: string }
    | undefined;

  if (!row && process.env.VERCEL) {
    // On Vercel serverless cold starts with /tmp SQLite, re-materialize a verified user stub
    // so valid tokens issued by another container continue working without session loss.
    const now = new Date().toISOString();
    const isGuestFlag = payload.isGuest === false ? 0 : 1;
    const email = payload.email || `session-${payload.uid.slice(0, 8)}@medilens.local`;
    const placeholderHash = hashPassword(crypto.randomBytes(24).toString('hex'));
    const placeholderRecovery = hashRecoveryCode(generateRecoveryCode());

    db.prepare(
      'INSERT OR IGNORE INTO users (id, email, password_hash, recovery_code_hash, is_guest, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(payload.uid, email, placeholderHash, placeholderRecovery, isGuestFlag, now);
    db.prepare(
      'INSERT OR IGNORE INTO profiles (user_id, full_name, preferred_language, updated_at) VALUES (?, ?, ?, ?)'
    ).run(payload.uid, isGuestFlag ? 'Guest Patient' : '', 'en', now);

    row = db
      .prepare('SELECT id, email, is_guest, created_at FROM users WHERE id = ?')
      .get(payload.uid) as
      | { id: string; email: string; is_guest: number; created_at: string }
      | undefined;
  }

  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    isGuest: row.is_guest === 1,
    createdAt: row.created_at,
  };
}

function createEphemeralGuestUser(res: Response): { user: AuthenticatedUser; token: string } {
  const userId = crypto.randomUUID();
  const email = `guest-${userId.slice(0, 8)}@medilens.local`;
  const now = new Date().toISOString();
  const randomSecret = crypto.randomBytes(24).toString('hex');

  db.prepare(
    'INSERT INTO users (id, email, password_hash, recovery_code_hash, is_guest, created_at) VALUES (?, ?, ?, ?, 1, ?)'
  ).run(userId, email, hashPassword(randomSecret), hashRecoveryCode(generateRecoveryCode()), now);

  db.prepare(
    'INSERT INTO profiles (user_id, full_name, preferred_language, updated_at) VALUES (?, ?, ?, ?)'
  ).run(userId, 'Guest Patient', 'en', now);

  const user: AuthenticatedUser = {
    id: userId,
    email,
    isGuest: true,
    createdAt: now,
  };
  const token = signSessionToken(userId, { email, isGuest: true });
  setSessionCookie(res, token);
  return { user, token };
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractRequestToken(req);

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const user = findOrHydrateUserFromPayload(payload);
  if (!user) {
    res.status(401).json({ error: 'User account no longer exists.' });
    return;
  }

  req.user = user;
  next();
}

/**
 * Allows report extraction & analysis to proceed seamlessly for Guest mode or
 * when a session token is missing/expired across serverless cold starts.
 */
export function resolveOrGuestAuthForExtract(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  const token = extractRequestToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = findOrHydrateUserFromPayload(payload);
      if (user) {
        req.user = user;
        next();
        return;
      }
    }
  }

  const guest = createEphemeralGuestUser(res);
  req.user = guest.user;
  req.issuedToken = guest.token;
  next();
}
