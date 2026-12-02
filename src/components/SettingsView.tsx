import { useState } from 'react';
import { CheckCircle2, Copy, KeyRound, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { getT } from '../lib/i18n';
import type { Language, MedicalReport, UserAccount } from '../shared/types';

interface SettingsViewProps {
  user: UserAccount;
  reports: MedicalReport[];
  lang: Language;
  reducedMotion: boolean;
  onChangeLang: (lang: Language) => void;
  onToggleReducedMotion: (val: boolean) => void;
  onReportDeleted: (id: string) => void;
  onAccountDeleted: () => void;
}

export function SettingsView({
  user,
  reports,
  lang,
  reducedMotion,
  onChangeLang,
  onToggleReducedMotion,
  onReportDeleted,
  onAccountDeleted,
}: SettingsViewProps) {
  const t = getT(lang);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegenerateKey = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.regenerateRecoveryCode();
      setNewKey(res.recoveryCode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate recovery key.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReport = async (id: string) => {
    setError(null);
    try {
      await api.deleteReport(id);
      onReportDeleted(id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete report.');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount();
      onAccountDeleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.settings.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.settings.subtitle}</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Language Preferences */}
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
          <h2 className="font-display text-base font-bold text-[#102A43]">
            {t.settings.languageCard}
          </h2>
          <p className="mt-1 text-xs text-[#718096]">
            {lang === 'en'
              ? 'Switch interface, medical explanations, alerts, and recommendations between English and Tamil.'
              : 'பயன்பாட்டு மொழியை ஆங்கிலம் மற்றும் தமிழ் இடையே மாற்றவும்.'}
          </p>
          <div className="mt-4 inline-flex rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] p-1">
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-[#102A43] text-white' : 'text-[#718096]'
              }`}
            >
              English (Default)
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('ta')}
              className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                lang === 'ta' ? 'bg-[#102A43] text-white' : 'text-[#718096]'
              }`}
            >
              தமிழ் (Tamil)
            </button>
          </div>
        </div>

        {/* Reduced Motion Accessibility */}
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
          <h2 className="font-display text-base font-bold text-[#102A43]">
            {t.settings.motionCard}
          </h2>
          <p className="mt-1 text-xs text-[#718096]">{t.settings.reducedMotionDesc}</p>
          <label className="mt-4 flex items-center justify-between rounded-xl border border-[#E7EFF7] bg-[#F3F8FC] px-4 py-3 cursor-pointer">
            <span className="text-sm font-semibold text-[#102A43]">
              {t.settings.reducedMotionLabel}
            </span>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => onToggleReducedMotion(e.target.checked)}
              className="h-4 w-4 accent-[#102A43]"
            />
          </label>
        </div>
      </div>

      {/* Security & Recovery */}
      {!user.isGuest && (
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#102A43]">
                {t.settings.securityCard}
              </h2>
              <p className="mt-1 text-xs text-[#718096]">{user.email}</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleRegenerateKey}
              className="inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B59] disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#A8E6B0]" />
              <span>{t.settings.regenerateKeyBtn}</span>
            </button>
          </div>

          {newKey && (
            <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-[#DDF5E2] px-4 py-3">
              <code className="font-mono-tabular text-sm font-bold text-[#102A43]">{newKey}</code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(newKey).catch(() => undefined);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-white px-3 py-1 text-xs font-semibold text-[#102A43] cursor-pointer"
              >
                {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manage Stored Reports */}
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
        <h2 className="font-display text-base font-bold text-[#102A43]">{t.settings.dataCard}</h2>
        {reports.length === 0 ? (
          <p className="mt-2 text-xs text-[#718096]">No stored medical reports.</p>
        ) : (
          <div className="mt-4 divide-y divide-[#EEF4FA]">
            {reports.map((rep) => (
              <div key={rep.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#102A43]">{rep.title}</p>
                  <p className="font-mono-tabular text-xs text-[#718096]">
                    {rep.reportDate} · {rep.fileName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteReport(rep.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Delete Entire Account */}
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50/70 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
            <div className="flex-1">
              <p className="text-sm font-bold text-red-900">{t.settings.deleteAccountBtn}</p>
              <p className="mt-1 text-xs text-red-800">{t.settings.confirmDeleteText}</p>
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="DELETE"
                  className="font-mono-tabular rounded-lg border border-red-200 bg-white px-3 py-2 text-xs text-red-950 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={deleteConfirm !== 'DELETE' || busy}
                  onClick={handleDeleteAccount}
                  className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {t.settings.deleteAccountBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
