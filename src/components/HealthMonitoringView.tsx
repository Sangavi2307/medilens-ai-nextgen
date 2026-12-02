import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { getT } from '../lib/i18n';
import type { Language, MedicalReport } from '../shared/types';

interface HealthMonitoringViewProps {
  reports: MedicalReport[];
  lang: Language;
  onGoToUpload: () => void;
}

export function HealthMonitoringView({
  reports,
  lang,
  onGoToUpload,
}: HealthMonitoringViewProps) {
  const t = getT(lang);

  if (reports.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-10 text-center">
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.monitoring.title}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#718096]">
          {t.dashboard.noReportsBody}
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-6 rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] cursor-pointer"
        >
          {t.dashboard.uploadFirstBtn}
        </button>
      </div>
    );
  }

  const incompleteReports = reports.filter(
    (r) => !r.isReadable || r.ocrQuality !== 'high'
  );

  // Combine explicit AI alerts + any critical/warning test results across latest & recent reports
  const latestReport = reports[0];
  const criticalAlerts = latestReport.alerts.filter((a) => a.severity === 'critical');
  const warningAlerts = latestReport.alerts.filter((a) => a.severity !== 'critical');

  const criticalTests = latestReport.tests.filter((tst) => tst.severity === 'critical');
  const warningTests = latestReport.tests.filter(
    (tst) => tst.severity === 'warning' || (tst.status !== 'Within Normal Range' && tst.severity !== 'critical')
  );

  const hasCritical = criticalAlerts.length > 0 || criticalTests.length > 0;
  const hasWarning = warningAlerts.length > 0 || warningTests.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.monitoring.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.monitoring.subtitle}</p>
      </div>

      {/* Incomplete Data Safeguard */}
      {incompleteReports.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">{t.monitoring.incompleteWarning}</p>
            <p className="mt-1 text-xs text-amber-900">
              {incompleteReports.map((r) => `${r.title} (${r.reportDate})`).join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Priority 1: Critical / Urgent Findings (Red) */}
      {hasCritical && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-red-900">
            <AlertOctagon className="h-5 w-5 text-red-700" />
            <span>{t.monitoring.urgentSection}</span>
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {criticalAlerts.map((alert, idx) => (
              <div
                key={`ca-${idx}`}
                className="rounded-xl border border-red-300 bg-red-50 p-5 text-red-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-red-800">
                    URGENT · {alert.testName}
                  </span>
                  <span className="font-mono-tabular text-xs text-red-700">
                    {latestReport.reportDate}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold">
                  {lang === 'en' ? alert.titleEn : alert.titleTa}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed">
                  {lang === 'en' ? alert.reasonEn : alert.reasonTa}
                </p>
                <p className="mt-3 rounded-lg bg-white/80 p-3 text-xs font-semibold text-red-900">
                  {lang === 'en' ? alert.actionEn : alert.actionTa}
                </p>
              </div>
            ))}

            {criticalAlerts.length === 0 &&
              criticalTests.map((tst) => (
                <div
                  key={tst.id}
                  className="rounded-xl border border-red-300 bg-red-50 p-5 text-red-950"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-red-800">URGENT · {tst.testName}</span>
                    <span className="font-mono-tabular text-sm font-bold">
                      {tst.observedValueText} {tst.unit}
                    </span>
                  </div>
                  <p className="mt-2 text-sm">
                    {lang === 'en' ? tst.explanationEn : tst.explanationTa}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-red-800">
                    Reference: {tst.refRangeText || 'Unavailable'} · Prompt medical evaluation recommended.
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Priority 2: Warnings / Moderate Abnormalities (Amber) */}
      {hasWarning && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <span>{t.monitoring.warningSection}</span>
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {warningAlerts.map((alert, idx) => (
              <div
                key={`wa-${idx}`}
                className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-800">
                    WARNING · {alert.testName}
                  </span>
                  <span className="font-mono-tabular text-xs text-amber-700">
                    {latestReport.reportDate}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-base font-bold">
                  {lang === 'en' ? alert.titleEn : alert.titleTa}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed">
                  {lang === 'en' ? alert.reasonEn : alert.reasonTa}
                </p>
                <p className="mt-3 rounded-lg bg-white/80 p-3 text-xs font-semibold text-amber-900">
                  {lang === 'en' ? alert.actionEn : alert.actionTa}
                </p>
              </div>
            ))}

            {warningTests
              .filter((wt) => !warningAlerts.some((a) => a.testName === wt.testName))
              .map((tst) => (
                <div
                  key={tst.id}
                  className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-800">
                      {tst.status} · {tst.testName}
                    </span>
                    <span className="font-mono-tabular text-sm font-bold">
                      {tst.observedValueText} {tst.unit}
                    </span>
                  </div>
                  <p className="mt-2 text-sm">
                    {lang === 'en' ? tst.explanationEn : tst.explanationTa}
                  </p>
                  <p className="mt-2 text-xs text-amber-800">
                    Reference: {tst.refRangeText || 'See lab sheet'}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Normal State (only shown when latest report is readable and has no critical/warning findings) */}
      {!hasCritical && !hasWarning && latestReport.isReadable && (
        <div className="rounded-2xl border border-emerald-200 bg-[#DDF5E2] p-6 text-[#102A43]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h2 className="font-display text-lg font-bold">{t.monitoring.allClearTitle}</h2>
              <p className="mt-1 text-sm text-[#183247]">{t.monitoring.allClearBody}</p>
            </div>
          </div>
        </div>
      )}

      {/* Standard Clinical Context Card (Navy Blue) */}
      <div className="rounded-2xl border border-[#DCE7F2] bg-[#102A43] p-6 text-white">
        <p className="text-xs font-semibold text-[#A8E6B0]">
          {lang === 'en' ? 'Active Monitoring Summary' : 'தற்போதைய கண்காணிப்பு சுருக்கம்'}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#D8E5F0]">
          {lang === 'en'
            ? `Monitoring ${latestReport.tests.length} biomarkers from "${latestReport.title}" (${latestReport.reportDate}). Always seek urgent care for acute symptoms regardless of numeric lab thresholds.`
            : `"${latestReport.title}" (${latestReport.reportDate}) அறிக்கையில் உள்ள ${latestReport.tests.length} சோதனைகள் கண்காணிக்கப்படுகின்றன. கடுமையான அறிகுறிகள் இருந்தால் உடனடியாக மருத்துவ உதவியை நாடவும்.`}
        </p>
      </div>
    </div>
  );
}
