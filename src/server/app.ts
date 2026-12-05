import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { db } from './db.ts';
import {
  clearSessionCookie,
  generateRecoveryCode,
  hashPassword,
  hashRecoveryCode,
  requireAuth,
  requireCsrfHeader,
  resolveOrGuestAuthForExtract,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import {
  analyzeMedicalReport,
  generateNextTestRecommendations,
} from './gemini.ts';
import type {
  HealthProfile,
  LabTestResult,
  MedicalReport,
  SmartRecommendation,
} from '../shared/types.ts';

export const app = express();
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use('/api', requireCsrfHeader);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/bmp',
      'image/x-ms-bmp',
    ]);
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.bmp']);
    if (allowedMimes.has(file.mimetype.toLowerCase()) && allowedExts.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Allowed formats: PDF, PNG, JPG, JPEG, BMP.'));
    }
  },
});

function mapProfileRow(row: Record<string, unknown> | undefined): HealthProfile | null {
  if (!row) return null;
  return {
    userId: String(row.user_id),
    fullName: String(row.full_name || ''),
    age: typeof row.age === 'number' ? row.age : null,
    gender: (row.gender as HealthProfile['gender']) || '',
    heightCm: typeof row.height_cm === 'number' ? row.height_cm : null,
    weightKg: typeof row.weight_kg === 'number' ? row.weight_kg : null,
    medicalHistory: String(row.medical_history || ''),
    conditions: String(row.conditions || ''),
    medications: String(row.medications || ''),
    allergies: String(row.allergies || ''),
    preferredLanguage: row.preferred_language === 'ta' ? 'ta' : 'en',
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function getUserProfile(userId: string): HealthProfile | null {
  const row = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;
  return mapProfileRow(row);
}

function getUserReports(userId: string): MedicalReport[] {
  const reportRows = db
    .prepare('SELECT * FROM reports WHERE user_id = ? ORDER BY report_date DESC, created_at DESC')
    .all(userId) as Array<Record<string, unknown>>;

  const testStmt = db.prepare('SELECT * FROM test_results WHERE report_id = ? AND user_id = ?');

  return reportRows.map((r) => {
    const testRows = testStmt.all(String(r.id), userId) as Array<Record<string, unknown>>;
    const tests: LabTestResult[] = testRows.map((t) => ({
      id: String(t.id),
      reportId: String(t.report_id),
      testName: String(t.test_name),
      canonicalName: String(t.canonical_name),
      category: String(t.category),
      observedValue: typeof t.observed_value === 'number' ? t.observed_value : null,
      observedValueText: String(t.observed_value_text),
      unit: String(t.unit),
      refLow: typeof t.ref_low === 'number' ? t.ref_low : null,
      refHigh: typeof t.ref_high === 'number' ? t.ref_high : null,
      refRangeText: String(t.ref_range_text),
      status: t.status as LabTestResult['status'],
      severity: t.severity as LabTestResult['severity'],
      explanationEn: String(t.explanation_en),
      explanationTa: String(t.explanation_ta),
      possibleReasonsEn: String(t.possible_reasons_en),
      possibleReasonsTa: String(t.possible_reasons_ta),
      significanceEn: String(t.significance_en),
      significanceTa: String(t.significance_ta),
    }));

    return {
      id: String(r.id),
      userId: String(r.user_id),
      title: String(r.title),
      labName: String(r.lab_name),
      reportDate: String(r.report_date),
      fileName: String(r.file_name),
      fileType: String(r.file_type),
      fileSize: Number(r.file_size),
      rawText: String(r.raw_text),
      ocrQuality: r.ocr_quality as MedicalReport['ocrQuality'],
      isReadable: r.is_readable === 1,
      readabilityMessage: String(r.readability_message),
      summaryEn: String(r.summary_en),
      summaryTa: String(r.summary_ta),
      glossary: JSON.parse(String(r.glossary_json || '[]')),
      doctorQuestionsEn: JSON.parse(String(r.doctor_questions_en_json || '[]')),
      doctorQuestionsTa: JSON.parse(String(r.doctor_questions_ta_json || '[]')),
      alerts: JSON.parse(String(r.alerts_json || '[]')),
      tests,
      createdAt: String(r.created_at),
    };
  });
}

// --- Health Check ---

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// --- Auth Routes ---

app.post('/api/auth/register', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const recoveryCode = generateRecoveryCode();

  const insertTx = db.transaction(() => {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, recovery_code_hash, is_guest, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).run(id, email, hashPassword(password), hashRecoveryCode(recoveryCode), now);

    db.prepare(
      'INSERT INTO profiles (user_id, full_name, preferred_language, updated_at) VALUES (?, ?, ?, ?)'
    ).run(id, fullName, 'en', now);
  });

  insertTx();

  const token = signSessionToken(id, { email, isGuest: false });
  setSessionCookie(res, token);

  res.status(201).json({
    user: { id, email, isGuest: false, createdAt: now },
    profile: getUserProfile(id),
    token,
    recoveryCode,
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db
    .prepare('SELECT id, email, password_hash, is_guest, created_at FROM users WHERE email = ?')
    .get(email) as
    | { id: string; email: string; password_hash: string; is_guest: number; created_at: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(user.id, {
    email: user.email,
    isGuest: user.is_guest === 1,
  });
  setSessionCookie(res, token);

  res.json({
    user: {
      id: user.id,
      email: user.email,
      isGuest: user.is_guest === 1,
      createdAt: user.created_at,
    },
    profile: getUserProfile(user.id),
    token,
  });
});

app.post('/api/auth/guest', (_req, res) => {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const guestEmail = `guest-${id.slice(0, 8)}@medilens.local`;
  const randomPass = crypto.randomBytes(24).toString('hex');
  const recoveryCode = generateRecoveryCode();

  const insertTx = db.transaction(() => {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, recovery_code_hash, is_guest, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    ).run(id, guestEmail, hashPassword(randomPass), hashRecoveryCode(recoveryCode), now);

    db.prepare(
      'INSERT INTO profiles (user_id, full_name, preferred_language, updated_at) VALUES (?, ?, ?, ?)'
    ).run(id, 'Guest Patient', 'en', now);
  });

  insertTx();

  const token = signSessionToken(id, { email: guestEmail, isGuest: true });
  setSessionCookie(res, token);

  res.status(201).json({
    user: { id, email: guestEmail, isGuest: true, createdAt: now },
    profile: getUserProfile(id),
    token,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const recoveryCode =
    typeof req.body?.recoveryCode === 'string' ? req.body.recoveryCode.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!email || !recoveryCode || newPassword.length < 8) {
    res.status(400).json({
      error: 'Email, recovery key, and a new password (8+ characters) are required.',
    });
    return;
  }

  const user = db
    .prepare('SELECT id, recovery_code_hash, is_guest FROM users WHERE email = ?')
    .get(email) as { id: string; recovery_code_hash: string; is_guest: number } | undefined;

  if (!user || user.is_guest === 1) {
    res.status(400).json({ error: 'Account not found or invalid recovery credentials.' });
    return;
  }

  const providedHash = hashRecoveryCode(recoveryCode);
  const storedBuf = Buffer.from(user.recovery_code_hash, 'hex');
  const providedBuf = Buffer.from(providedHash, 'hex');
  if (storedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(storedBuf, providedBuf)) {
    res.status(401).json({ error: 'Invalid recovery key.' });
    return;
  }

  const nextRecovery = generateRecoveryCode();
  db.prepare('UPDATE users SET password_hash = ?, recovery_code_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    hashRecoveryCode(nextRecovery),
    user.id
  );

  res.json({
    message: 'Password updated successfully. Save your new recovery key for future use.',
    newRecoveryCode: nextRecovery,
  });
});

app.post('/api/auth/regenerate-recovery-code', requireAuth, (req: AuthRequest, res) => {
  if (!req.user || req.user.isGuest) {
    res.status(403).json({ error: 'Recovery keys are available for registered accounts.' });
    return;
  }
  const nextRecovery = generateRecoveryCode();
  db.prepare('UPDATE users SET recovery_code_hash = ? WHERE id = ?').run(
    hashRecoveryCode(nextRecovery),
    req.user.id
  );
  res.json({ recoveryCode: nextRecovery });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const profile = getUserProfile(req.user.id);
  const token = signSessionToken(req.user.id, {
    email: req.user.email,
    isGuest: req.user.isGuest,
  });
  res.json({ user: req.user, profile, token });
});

app.delete('/api/auth/account', requireAuth, (req: AuthRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

// --- Profile Routes ---

app.get('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const profile = getUserProfile(req.user!.id);
  res.json({ profile });
});

app.put('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const body = req.body || {};

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
  const age =
    body.age === null || body.age === '' || body.age === undefined
      ? null
      : Math.max(0, Math.min(125, Math.round(Number(body.age))));
  const gender = typeof body.gender === 'string' ? body.gender.slice(0, 40) : '';
  const heightCm =
    body.heightCm === null || body.heightCm === '' || body.heightCm === undefined
      ? null
      : Math.max(30, Math.min(260, Number(body.heightCm)));
  const weightKg =
    body.weightKg === null || body.weightKg === '' || body.weightKg === undefined
      ? null
      : Math.max(2, Math.min(400, Number(body.weightKg)));
  const medicalHistory =
    typeof body.medicalHistory === 'string' ? body.medicalHistory.trim().slice(0, 2000) : '';
  const conditions =
    typeof body.conditions === 'string' ? body.conditions.trim().slice(0, 1000) : '';
  const medications =
    typeof body.medications === 'string' ? body.medications.trim().slice(0, 1000) : '';
  const allergies =
    typeof body.allergies === 'string' ? body.allergies.trim().slice(0, 1000) : '';
  const preferredLanguage = body.preferredLanguage === 'ta' ? 'ta' : 'en';
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO profiles (
      user_id, full_name, age, gender, height_cm, weight_kg,
      medical_history, conditions, medications, allergies, preferred_language, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      full_name = excluded.full_name,
      age = excluded.age,
      gender = excluded.gender,
      height_cm = excluded.height_cm,
      weight_kg = excluded.weight_kg,
      medical_history = excluded.medical_history,
      conditions = excluded.conditions,
      medications = excluded.medications,
      allergies = excluded.allergies,
      preferred_language = excluded.preferred_language,
      updated_at = excluded.updated_at`
  ).run(
    userId,
    fullName,
    Number.isFinite(age) ? age : null,
    gender,
    Number.isFinite(heightCm) ? heightCm : null,
    Number.isFinite(weightKg) ? weightKg : null,
    medicalHistory,
    conditions,
    medications,
    allergies,
    preferredLanguage,
    now
  );

  res.json({ profile: getUserProfile(userId) });
});

// --- Medical Reports & OCR/AI Analysis Routes ---

app.get('/api/reports', requireAuth, (req: AuthRequest, res) => {
  const reports = getUserReports(req.user!.id);
  res.json({ reports });
});

app.post('/api/reports/analyze', resolveOrGuestAuthForExtract, (req: AuthRequest, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'File exceeds the 20 MB maximum size limit.' });
        return;
      }
      res.status(400).json({ error: uploadErr.message || 'File upload validation failed.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select a medical report file (PDF, PNG, JPG, or BMP).' });
      return;
    }

    try {
      const userId = req.user!.id;
      const profile = getUserProfile(userId);

      const rawMime = req.file.mimetype.toLowerCase();
      const effectiveMime =
        rawMime === 'image/jpg'
          ? 'image/jpeg'
          : rawMime === 'image/bmp' || rawMime === 'image/x-ms-bmp'
            ? 'image/png'
            : rawMime;

      let bufferToAnalyze = req.file.buffer;
      if (
        (rawMime === 'image/bmp' || rawMime === 'image/x-ms-bmp') &&
        typeof req.body?.normalizedPngBase64 === 'string' &&
        req.body.normalizedPngBase64.startsWith('data:image/png;base64,')
      ) {
        const b64 = req.body.normalizedPngBase64.split(',')[1];
        bufferToAnalyze = Buffer.from(b64, 'base64');
      }

      const analysis = await analyzeMedicalReport({
        fileBuffer: bufferToAnalyze,
        mimeType: effectiveMime,
        fileName: req.file.originalname,
        profile,
      });

      const reportId = crypto.randomUUID();
      const now = new Date().toISOString();
      const customReportDate =
        typeof req.body?.reportDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.reportDate)
          ? req.body.reportDate
          : /^\d{4}-\d{2}-\d{2}$/.test(analysis.reportDate)
            ? analysis.reportDate
            : now.slice(0, 10);

      const saveTx = db.transaction(() => {
        db.prepare(
          `INSERT INTO reports (
            id, user_id, title, lab_name, report_date, file_name, file_type, file_size,
            raw_text, ocr_quality, is_readable, readability_message,
            summary_en, summary_ta, glossary_json,
            doctor_questions_en_json, doctor_questions_ta_json, alerts_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          reportId,
          userId,
          analysis.reportTitle || req.file!.originalname,
          analysis.labName || 'Clinical Laboratory',
          customReportDate,
          req.file!.originalname,
          req.file!.mimetype,
          req.file!.size,
          analysis.rawText || '',
          analysis.ocrQuality || (analysis.isReadable ? 'high' : 'unreadable'),
          analysis.isReadable ? 1 : 0,
          analysis.readabilityMessage || '',
          analysis.summaryEn || '',
          analysis.summaryTa || '',
          JSON.stringify(analysis.glossary || []),
          JSON.stringify(analysis.doctorQuestionsEn || []),
          JSON.stringify(analysis.doctorQuestionsTa || []),
          JSON.stringify(analysis.alerts || []),
          now
        );

        const insertTest = db.prepare(
          `INSERT INTO test_results (
            id, report_id, user_id, test_name, canonical_name, category,
            observed_value, observed_value_text, unit, ref_low, ref_high, ref_range_text,
            status, severity, explanation_en, explanation_ta,
            possible_reasons_en, possible_reasons_ta, significance_en, significance_ta
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        for (const t of analysis.tests || []) {
          const validStatus =
            t.status === 'Below Normal' ||
            t.status === 'Within Normal Range' ||
            t.status === 'Above Normal' ||
            t.status === 'Indeterminate'
              ? t.status
              : 'Indeterminate';
          const validSeverity =
            t.severity === 'normal' || t.severity === 'warning' || t.severity === 'critical'
              ? t.severity
              : 'normal';

          insertTest.run(
            crypto.randomUUID(),
            reportId,
            userId,
            t.testName,
            t.canonicalName || t.testName,
            t.category || 'General Panel',
            typeof t.observedValue === 'number' && Number.isFinite(t.observedValue)
              ? t.observedValue
              : null,
            t.observedValueText || '',
            t.unit || '',
            typeof t.refLow === 'number' && Number.isFinite(t.refLow) ? t.refLow : null,
            typeof t.refHigh === 'number' && Number.isFinite(t.refHigh) ? t.refHigh : null,
            t.refRangeText || '',
            validStatus,
            validSeverity,
            t.explanationEn || '',
            t.explanationTa || '',
            t.possibleReasonsEn || '',
            t.possibleReasonsTa || '',
            t.significanceEn || '',
            t.significanceTa || ''
          );
        }
      });

      saveTx();

      const reports = getUserReports(userId);
      const created = reports.find((r) => r.id === reportId);
      res.status(201).json({
        report: created,
        ...(req.issuedToken ? { sessionToken: req.issuedToken, user: req.user } : {}),
      });
    } catch (err: unknown) {
      console.error('Report analysis error:', err);
      const message =
        err instanceof Error ? err.message : 'Unable to process the uploaded medical report.';
      if (/timeout|timed out|504/i.test(message)) {
        res.status(504).json({
          error: 'Report analysis timed out. Please try again.',
        });
        return;
      }
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(statusCode).json({ error: message });
    }
  });
});

app.patch('/api/reports/:reportId/raw-text', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const reportId = req.params.reportId;
  const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';

  const info = db
    .prepare('UPDATE reports SET raw_text = ? WHERE id = ? AND user_id = ?')
    .run(rawText, reportId, userId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/reports/:reportId', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const reportId = req.params.reportId;
  const info = db
    .prepare('DELETE FROM reports WHERE id = ? AND user_id = ?')
    .run(reportId, userId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Smart Next-Test Recommendations ---

app.get('/api/recommendations', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM recommendations WHERE user_id = ? ORDER BY saved DESC, created_at DESC')
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const recommendations: SmartRecommendation[] = rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    reportId: r.report_id ? String(r.report_id) : null,
    testName: String(r.test_name),
    priority: r.priority as SmartRecommendation['priority'],
    rationaleEn: String(r.rationale_en),
    rationaleTa: String(r.rationale_ta),
    discussionPointsEn: String(r.discussion_points_en),
    discussionPointsTa: String(r.discussion_points_ta),
    symptomsContext: String(r.symptoms_context || ''),
    saved: r.saved === 1,
    createdAt: String(r.created_at),
  }));

  res.json({ recommendations });
});

app.post('/api/recommendations/generate', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim().slice(0, 1000) : '';
  const profile = getUserProfile(userId);
  const reports = getUserReports(userId).slice(0, 5);

  if (reports.length === 0 && !symptoms && !profile?.conditions && !profile?.medicalHistory) {
    res.status(400).json({
      error: 'Upload at least one medical report or enter symptoms/health profile details first.',
    });
    return;
  }

  try {
    const generated = await generateNextTestRecommendations({
      profile,
      recentReports: reports.map((r) => ({
        title: r.title,
        reportDate: r.reportDate,
        tests: r.tests.map((t) => ({
          testName: t.testName,
          observedValueText: t.observedValueText,
          unit: t.unit,
          status: t.status,
          refRangeText: t.refRangeText,
        })),
      })),
      symptoms,
    });

    const now = new Date().toISOString();
    const latestReportId = reports[0]?.id ?? null;

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM recommendations WHERE user_id = ? AND saved = 0').run(userId);
      const insert = db.prepare(
        `INSERT INTO recommendations (
          id, user_id, report_id, test_name, priority,
          rationale_en, rationale_ta, discussion_points_en, discussion_points_ta,
          symptoms_context, saved, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      );

      for (const rec of generated) {
        insert.run(
          crypto.randomUUID(),
          userId,
          latestReportId,
          rec.testName,
          rec.priority,
          rec.rationaleEn,
          rec.rationaleTa,
          rec.discussionPointsEn,
          rec.discussionPointsTa,
          symptoms,
          now
        );
      }
    });

    tx();

    const rows = db
      .prepare('SELECT * FROM recommendations WHERE user_id = ? ORDER BY saved DESC, created_at DESC')
      .all(userId) as Array<Record<string, unknown>>;

    const recommendations: SmartRecommendation[] = rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      reportId: r.report_id ? String(r.report_id) : null,
      testName: String(r.test_name),
      priority: r.priority as SmartRecommendation['priority'],
      rationaleEn: String(r.rationale_en),
      rationaleTa: String(r.rationale_ta),
      discussionPointsEn: String(r.discussion_points_en),
      discussionPointsTa: String(r.discussion_points_ta),
      symptomsContext: String(r.symptoms_context || ''),
      saved: r.saved === 1,
      createdAt: String(r.created_at),
    }));

    res.json({ recommendations });
  } catch (err: unknown) {
    console.error('Recommendation generation error:', err);
    const message =
      err instanceof Error ? err.message : 'Failed to generate follow-up recommendations.';
    if (/timeout|timed out|504/i.test(message)) {
      res.status(504).json({
        error: 'Recommendation request timed out. Please try again.',
      });
      return;
    }
    const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(statusCode).json({ error: message });
  }
});

app.patch('/api/recommendations/:id/toggle-save', requireAuth, (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const id = req.params.id;
  const saved = req.body?.saved ? 1 : 0;

  const info = db
    .prepare('UPDATE recommendations SET saved = ? WHERE id = ? AND user_id = ?')
    .run(saved, id, userId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Recommendation not found.' });
    return;
  }
  res.json({ ok: true, saved: saved === 1 });
});

app.delete('/api/recommendations/:id', requireAuth, (req: AuthRequest, res) => {
  const info = db
    .prepare('DELETE FROM recommendations WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Recommendation not found.' });
    return;
  }
  res.json({ ok: true });
});
