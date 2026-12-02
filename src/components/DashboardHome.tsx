import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileDown,
  FileText,
  FileUp,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MedicalScene3D } from './MedicalScene3D';
import { exportClinicalReportPdf } from '../lib/pdfExport';
import { getAgeBasedScreeningGuidance } from '../lib/screening';
import { getT } from '../lib/i18n';
import type {
  HealthProfile,
  Language,
  MedicalReport,
  SmartRecommendation,
  UserAccount,
} from '../shared/types';

export type NavSection =
  | 'dashboard'
  | 'profile'
  | 'screening'
  | 'analysis'
  | 'explanation'
  | 'monitoring'
  | 'tracking'
  | 'recommendations'
  | 'settings';

interface DashboardHomeProps {
  user: UserAccount;
  profile: HealthProfile | null;
  reports: MedicalReport[];
  recommendations: SmartRecommendation[];
  lang: Language;
  reducedMotion: boolean;
  onNavigate: (section: NavSection, reportId?: string) => void;
}

export function DashboardHome({
  user,
  profile,
  reports,
  recommendations,
  lang,
  reducedMotion,
  onNavigate,
}: DashboardHomeProps) {
  const t = getT(lang);

  const allTests = reports.flatMap((r) => r.tests);
  const normalCount = allTests.filter((tst) => tst.status === 'Within Normal Range').length;
  const abnormalCount = allTests.filter(
    (tst) => tst.status === 'Below Normal' || tst.status === 'Above Normal'
  ).length;
  const criticalCount = reports.reduce(
    (acc, rep) => acc + rep.alerts.filter((a) => a.severity === 'critical').length,
    0
  );
  const totalAlerts = reports.reduce((acc, rep) => acc + rep.alerts.length, 0);

  const latestReport = reports[0] || null;
  const screeningItems = getAgeBasedScreeningGuidance(profile).slice(0, 3);

  const bmi =
    profile?.heightCm && profile?.weightKg
      ? (profile.weightKg / Math.pow(profile.heightCm / 100, 2)).toFixed(1)
      : null;

  // Find most common numeric biomarker for quick trend chart
  const markerCounts = new Map<string, { label: string; count: number; unit: string }>();
  for (const rep of reports) {
    for (const tst of rep.tests) {
      if (tst.observedValue !== null) {
        const key = tst.canonicalName.toLowerCase();
        const prev = markerCounts.get(key);
        markerCounts.set(key, {
          label: tst.canonicalName,
          count: (prev?.count || 0) + 1,
          unit: tst.unit,
        });
      }
    }
  }
  const topMarker = Array.from(markerCounts.entries()).sort((a, b) => b[1].count - a[1].count)[0];
  const trendData = topMarker
    ? [...reports]
        .reverse()
        .map((rep) => {
          const match = rep.tests.find(
            (tst) => tst.canonicalName.toLowerCase() === topMarker[0] && tst.observedValue !== null
          );
          return match && match.observedValue !== null
            ? { date: rep.reportDate, value: match.observedValue }
            : null;
        })
        .filter((d): d is { date: string; value: number } => d !== null)
    : [];

  return (
    <div className="space-y-6">
      {/* Welcome & Profile Summary Banner */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl bg-[#102A43] p-6 text-white lg:col-span-8">
          <div>
            <p className="text-xs font-semibold text-[#A8E6B0]">
              {user.isGuest ? t.sidebar.guestAccount : t.sidebar.registeredAccount}
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {t.dashboard.welcome}, {profile?.fullName || user.email.split('@')[0]}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[#D8E5F0]">{t.tagline}</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#D8E5F0]">
              <span>
                {lang === 'en' ? 'Age' : 'வயது'}:{' '}
                <strong className="font-mono-tabular text-white">{profile?.age ?? '—'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {lang === 'en' ? 'Gender' : 'பாலினம்'}:{' '}
                <strong className="text-white">{profile?.gender || '—'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                BMI: <strong className="font-mono-tabular text-white">{bmi ?? '—'}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="rounded-lg border border-white/25 bg-[#163B59] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e4b70] transition-colors cursor-pointer"
              >
                {t.dashboard.completeProfileBtn}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#A8E6B0] px-4 py-2 text-xs font-bold text-[#102A43] hover:bg-[#95dc9e] transition-colors cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>{t.sidebar.analysis}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3D Human Anatomy & Vital Pulse Visual */}
        <div className="overflow-hidden rounded-2xl border border-[#DCE7F2] bg-[#163B59] p-2 lg:col-span-4">
          <MedicalScene3D
            mode="anatomy"
            reducedMotion={reducedMotion}
            label="3D Human Health Overview Silhouette"
            className="min-h-[210px]"
          />
        </div>
      </div>

      {/* 4 Health Overview KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
          <p className="text-xs font-semibold text-[#718096]">{t.dashboard.overviewReports}</p>
          <p className="font-mono-tabular mt-2 text-3xl font-bold text-[#102A43]">{reports.length}</p>
        </div>
        <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
          <p className="text-xs font-semibold text-[#718096]">{t.dashboard.overviewNormal}</p>
          <p className="font-mono-tabular mt-2 text-3xl font-bold text-emerald-700">{normalCount}</p>
        </div>
        <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
          <p className="text-xs font-semibold text-[#718096]">{t.dashboard.overviewAbnormal}</p>
          <p className="font-mono-tabular mt-2 text-3xl font-bold text-amber-700">{abnormalCount}</p>
        </div>
        <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
          <p className="text-xs font-semibold text-[#718096]">{t.dashboard.overviewAlerts}</p>
          <p
            className={`font-mono-tabular mt-2 text-3xl font-bold ${
              criticalCount > 0 ? 'text-red-700' : 'text-[#102A43]'
            }`}
          >
            {totalAlerts}
          </p>
        </div>
      </div>

      {/* Empty State or Populated Clinical Grid */}
      {reports.length === 0 ? (
        <div className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-[#DCE7F2] bg-white p-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-[#102A43]">
              {t.dashboard.noReportsTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#718096]">
              {t.dashboard.noReportsBody}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
            >
              <FileUp className="h-4 w-4 text-[#A8E6B0]" />
              <span>{t.dashboard.uploadFirstBtn}</span>
            </button>
          </div>
          <div className="overflow-hidden rounded-xl bg-[#102A43] p-2 lg:col-span-5">
            <MedicalScene3D
              mode="scanner"
              reducedMotion={reducedMotion}
              label="3D Medical Report Upload Scanner"
              className="min-h-[220px]"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Latest Report Summary + Trend Preview */}
          <div className="space-y-6 lg:col-span-7">
            {latestReport && (
              <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#718096]">{t.dashboard.latestReport}</p>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#102A43]">
                      {latestReport.title}
                    </h2>
                    <p className="font-mono-tabular mt-0.5 text-xs text-[#718096]">
                      {latestReport.labName} · {latestReport.reportDate} · {latestReport.tests.length} tests
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('explanation', latestReport.id)}
                      className="rounded-lg bg-[#102A43] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B59] cursor-pointer"
                    >
                      {t.sidebar.explanation}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportClinicalReportPdf({
                          report: latestReport,
                          profile,
                          allReports: reports,
                          lang,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-3 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#DDF5E2] cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#183247]">
                  {lang === 'en' ? latestReport.summaryEn : latestReport.summaryTa}
                </p>
              </div>
            )}

            {/* Trend Chart Preview */}
            <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#102A43]">
                    {t.dashboard.trendSnapshot}
                  </h2>
                  <p className="text-xs text-[#718096]">
                    {topMarker ? `${topMarker[1].label} (${topMarker[1].unit})` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tracking')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#163B59] hover:underline cursor-pointer"
                >
                  <span>{t.sidebar.tracking}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {trendData.length > 0 ? (
                <div className="mt-4 h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7EFF7" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#718096' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#718096' }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="#102A43"
                        strokeWidth={2}
                        dot={{ r: 4, fill: '#A8E6B0', stroke: '#102A43', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#718096]">
                  Numeric biomarker trend appears automatically once reports include numeric values.
                </p>
              )}
            </div>

            {/* Recent Reports List */}
            <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
              <h2 className="font-display text-base font-bold text-[#102A43]">
                {t.dashboard.recentReports}
              </h2>
              <div className="mt-4 divide-y divide-[#EEF4FA]">
                {reports.slice(0, 4).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-4 w-4 shrink-0 text-[#163B59]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#102A43]">{rep.title}</p>
                        <p className="font-mono-tabular text-xs text-[#718096]">
                          {rep.reportDate} · {rep.tests.length} tests
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('analysis', rep.id)}
                      className="rounded-lg border border-[#DCE7F2] px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-[#F3F8FC] whitespace-nowrap cursor-pointer"
                    >
                      {lang === 'en' ? 'Inspect' : 'பார்'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Alerts, Screening, Next-Test Suggestions */}
          <div className="space-y-6 lg:col-span-5">
            {/* Recent Alerts */}
            <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#102A43]">
                  {t.dashboard.recentAlerts}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('monitoring')}
                  className="text-xs font-semibold text-[#163B59] hover:underline cursor-pointer"
                >
                  {lang === 'en' ? 'View All' : 'அனைத்தும்'}
                </button>
              </div>
              {latestReport && latestReport.alerts.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {latestReport.alerts.slice(0, 3).map((al, i) => (
                    <div
                      key={i}
                      className={`rounded-xl border p-3.5 text-xs ${
                        al.severity === 'critical'
                          ? 'border-red-200 bg-red-50 text-red-950'
                          : 'border-amber-200 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        {al.severity === 'critical' ? (
                          <ShieldAlert className="h-4 w-4 text-red-700" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-700" />
                        )}
                        <span>{al.testName}</span>
                      </div>
                      <p className="mt-1 leading-relaxed">
                        {lang === 'en' ? al.titleEn : al.titleTa}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#DDF5E2] p-3.5 text-xs font-medium text-[#102A43]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{t.monitoring.allClearTitle}</span>
                </div>
              )}
            </div>

            {/* Preventive Screening Snapshot */}
            <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#102A43]">
                  {t.dashboard.screeningSnapshot}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('screening')}
                  className="text-xs font-semibold text-[#163B59] hover:underline cursor-pointer"
                >
                  {lang === 'en' ? 'Details' : 'விவரம்'}
                </button>
              </div>
              {screeningItems.length === 0 ? (
                <p className="mt-3 text-xs text-[#718096]">{t.screening.incompleteProfile}</p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {screeningItems.map((s) => (
                    <li key={s.id} className="rounded-lg bg-[#F3F8FC] p-3 text-xs">
                      <p className="font-bold text-[#102A43]">
                        {lang === 'en' ? s.titleEn : s.titleTa}
                      </p>
                      <p className="mt-0.5 text-[#718096]">
                        {lang === 'en' ? s.intervalEn : s.intervalTa}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Smart Next-Test Suggestions */}
            <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#102A43]">
                  {t.dashboard.nextTestSnapshot}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('recommendations')}
                  className="text-xs font-semibold text-[#163B59] hover:underline cursor-pointer"
                >
                  {lang === 'en' ? 'Explore' : 'பார்க்க'}
                </button>
              </div>
              {recommendations.length === 0 ? (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[#F3F8FC] p-3.5 text-xs text-[#718096]">
                  <span>
                    {lang === 'en'
                      ? 'Generate follow-up discussion points based on your reports.'
                      : 'உங்கள் அறிக்கைகளின் அடிப்படையில் அடுத்தகட்ட ஆலோசனைகளைப் பெறுங்கள்.'}
                  </span>
                  <Stethoscope className="h-4 w-4 shrink-0 text-[#163B59]" />
                </div>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {recommendations.slice(0, 3).map((rec) => (
                    <li key={rec.id} className="rounded-lg bg-[#F3F8FC] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#102A43]">{rec.testName}</span>
                        <span className="text-[11px] font-semibold text-[#163B59]">
                          {rec.priority}
                        </span>
                      </div>
                      <p className="mt-1 text-[#718096] line-clamp-2">
                        {lang === 'en' ? rec.rationaleEn : rec.rationaleTa}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
