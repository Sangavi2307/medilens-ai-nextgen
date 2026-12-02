import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Copy, KeyRound, Lock, Mail, UserCheck } from 'lucide-react';
import { api } from '../lib/api';
import { getT } from '../lib/i18n';
import type { HealthProfile, Language, UserAccount } from '../shared/types';

interface AuthViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onBackToLanding: () => void;
  onAuthenticated: (data: { user: UserAccount; profile: HealthProfile | null }) => void;
}

type AuthTab = 'login' | 'register' | 'reset';

export function AuthView({
  lang,
  onChangeLang,
  onBackToLanding,
  onAuthenticated,
}: AuthViewProps) {
  const t = getT(lang);
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [pendingRecovery, setPendingRecovery] = useState<{
    code: string;
    user: UserAccount;
    profile: HealthProfile | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (tab === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated({ user: res.user, profile: res.profile });
      } else if (tab === 'register') {
        if (password.length < 8) {
          throw new Error(
            lang === 'en'
              ? 'Password must be at least 8 characters long.'
              : 'கடவுச்சொல் குறைந்தது 8 எழுத்துக்கள் இருக்க வேண்டும்.'
          );
        }
        const res = await api.register({ email, password, fullName });
        setPendingRecovery({
          code: res.recoveryCode,
          user: res.user,
          profile: res.profile,
        });
      } else {
        const res = await api.resetPassword({ email, recoveryCode, newPassword });
        setSuccessMsg(`${res.message} (${res.newRecoveryCode})`);
        setRecoveryCode('');
        setNewPassword('');
        setTab('login');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.guestLogin();
      onAuthenticated({ user: res.user, profile: res.profile });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start guest session.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecovery = async () => {
    if (!pendingRecovery) return;
    await navigator.clipboard.writeText(pendingRecovery.code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (pendingRecovery) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F8FC] px-6 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#DCE7F2] bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#DDF5E2] text-[#102A43]">
            <KeyRound className="h-6 w-6" />
          </div>
          <h2 className="mt-5 font-display text-2xl font-bold text-[#102A43]">
            {t.auth.recoveryNoticeTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#718096]">
            {t.auth.recoveryNoticeBody}
          </p>

          <div className="mt-6 flex items-center justify-between rounded-xl border border-[#DCE7F2] bg-[#F3F8FC] px-4 py-3">
            <code className="font-mono-tabular text-base font-bold tracking-wider text-[#102A43]">
              {pendingRecovery.code}
            </code>
            <button
              type="button"
              onClick={handleCopyRecovery}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#102A43] border border-[#DCE7F2] hover:bg-[#DDF5E2] transition-colors cursor-pointer"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onAuthenticated({ user: pendingRecovery.user, profile: pendingRecovery.profile })
            }
            className="mt-6 w-full rounded-lg bg-[#102A43] px-5 py-3 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
          >
            {t.auth.confirmSavedKey}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F8FC] px-6 py-10">
      <div className="mx-auto flex max-w-5xl items-center justify-between">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#102A43] hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.auth.backToLanding}</span>
        </button>

        <div className="inline-flex items-center rounded-lg border border-[#DCE7F2] bg-white p-1">
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              lang === 'en' ? 'bg-[#102A43] text-white' : 'text-[#718096] hover:text-[#102A43]'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('ta')}
            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              lang === 'ta' ? 'bg-[#102A43] text-white' : 'text-[#718096] hover:text-[#102A43]'
            }`}
          >
            தமிழ்
          </button>
        </div>
      </div>

      <div className="mx-auto mt-10 grid max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-[#DCE7F2] bg-white shadow-sm lg:grid-cols-12">
        <div className="flex flex-col justify-between bg-[#102A43] p-8 text-white lg:col-span-5">
          <div>
            <p className="font-display text-2xl font-bold tracking-tight">MediLens AI</p>
            <p className="mt-2 text-sm text-[#D8E5F0]">{t.tagline}</p>

            <div className="mt-8 space-y-4 text-sm text-[#D8E5F0]">
              <p>
                {lang === 'en'
                  ? 'Private, user-isolated laboratory report vault with bilingual English and Tamil clinical explanations.'
                  : 'தனிப்பட்ட ஆய்வக அறிக்கை சேமிப்பு மற்றும் எளிய தமிழ் & ஆங்கில மருத்துவ விளக்கங்கள்.'}
              </p>
              <p>
                {lang === 'en'
                  ? 'Upload PDF, PNG, JPG, or BMP reports up to 20 MB and track longitudinal trends safely.'
                  : '20 MB வரை உள்ள PDF அல்லது படங்களைப் பதிவேற்றி உங்கள் உடல்நலப் போக்குகளைக் கண்காணிக்கவும்.'}
              </p>
            </div>
          </div>

          <div className="mt-8 overflow-hidden rounded-xl border border-white/10 bg-[#163B59]">
            <img
              src="/src/assets/images/precision_diagnostic_vials_1796190986816.jpg"
              alt="Clinical laboratory precision vials"
              referrerPolicy="no-referrer"
              className="h-44 w-full object-cover"
            />
          </div>
        </div>

        <div className="p-8 lg:col-span-7">
          <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.auth.welcomeTitle}</h1>
          <p className="mt-1.5 text-sm text-[#718096]">{t.auth.welcomeSubtitle}</p>

          {/* Segmented Auth Tabs */}
          <div className="mt-6 flex items-center gap-1 rounded-lg bg-[#F3F8FC] p-1">
            {(['login', 'register', 'reset'] as AuthTab[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setTab(mode);
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === mode
                    ? 'bg-white text-[#102A43] shadow-sm'
                    : 'text-[#718096] hover:text-[#102A43]'
                }`}
              >
                {mode === 'login'
                  ? t.auth.loginTab
                  : mode === 'register'
                    ? t.auth.registerTab
                    : t.auth.resetTab}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-[#DDF5E2] px-4 py-3 text-sm text-[#102A43]">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#183247]">
                  {t.auth.fullNameLabel}
                </label>
                <div className="relative mt-1.5">
                  <UserCheck className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#718096]" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Ramanathan"
                    className="w-full rounded-lg border border-[#DCE7F2] bg-white py-2.5 pl-10 pr-3 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#183247]">
                {t.auth.emailLabel}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#718096]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-[#DCE7F2] bg-white py-2.5 pl-10 pr-3 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                />
              </div>
            </div>

            {tab !== 'reset' && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#183247]">
                    {t.auth.passwordLabel}
                  </label>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={() => setTab('reset')}
                      className="text-xs font-semibold text-[#163B59] hover:underline cursor-pointer"
                    >
                      {t.auth.forgotLink}
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#718096]" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[#DCE7F2] bg-white py-2.5 pl-10 pr-3 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {tab === 'reset' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#183247]">
                    {t.auth.recoveryCodeLabel}
                  </label>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#718096]" />
                    <input
                      type="text"
                      required
                      value={recoveryCode}
                      onChange={(e) => setRecoveryCode(e.target.value)}
                      placeholder="XXXX-XXXX-XXXX"
                      className="font-mono-tabular w-full rounded-lg border border-[#DCE7F2] bg-white py-2.5 pl-10 pr-3 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#183247]">
                    {t.auth.newPasswordLabel}
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#718096]" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-[#DCE7F2] bg-white py-2.5 pl-10 pr-3 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#102A43] px-5 py-3 text-sm font-semibold text-white hover:bg-[#163B59] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading
                ? '...'
                : tab === 'login'
                  ? t.auth.signInBtn
                  : tab === 'register'
                    ? t.auth.registerBtn
                    : t.auth.resetBtn}
            </button>
          </form>

          <div className="mt-6 border-t border-[#E7EFF7] pt-5">
            <button
              type="button"
              disabled={loading}
              onClick={handleGuest}
              className="w-full rounded-lg border border-[#DCE7F2] bg-[#DDF5E2] px-5 py-2.5 text-sm font-semibold text-[#102A43] hover:bg-[#A8E6B0] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {t.auth.guestBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
