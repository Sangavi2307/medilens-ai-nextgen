import { AlertCircle, BookOpen, FileDown, HelpCircle, ShieldCheck } from 'lucide-react';
import { exportClinicalReportPdf } from '../lib/pdfExport';
import { getT } from '../lib/i18n';
import type { HealthProfile, Language, MedicalReport } from '../shared/types';

interface AIExplanationViewProps {
  reports: MedicalReport[];
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
  profile: HealthProfile | null;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onGoToUpload: () => void;
}

export function AIExplanationView({
  reports,
  selectedReportId,
  onSelectReport,
  profile,
  lang,
  onChangeLang,
  onGoToUpload,
}: AIExplanationViewProps) {
  const t = getT(lang);
  const report = reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  if (!report) {
    return (
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-10 text-center">
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.explanation.title}</h1>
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

  const questions = lang === 'en' ? report.doctorQuestionsEn : report.doctorQuestionsTa;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.explanation.title}</h1>
          <p className="mt-1 text-sm text-[#718096]">{t.explanation.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={report.id}
            onChange={(e) => onSelectReport(e.target.value)}
            className="rounded-lg border border-[#DCE7F2] bg-white px-3 py-2 text-xs font-semibold text-[#102A43]"
          >
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                {r.reportDate} — {r.title}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#DCE7F2] bg-white p-1">
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'en' ? 'bg-[#102A43] text-white' : 'text-[#718096]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('ta')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'ta' ? 'bg-[#102A43] text-white' : 'text-[#718096]'
              }`}
            >
              தமிழ்
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              exportClinicalReportPdf({ report, profile, allReports: reports, lang })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#A8E6B0] px-4 py-2 text-xs font-bold text-[#102A43] hover:bg-[#95dc9e] transition-colors cursor-pointer"
          >
            <FileDown className="h-4 w-4" />
            <span>{t.explanation.exportPdfBtn}</span>
          </button>
        </div>
      </div>

      {/* Uncertainty & Non-Diagnostic Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F2] bg-white p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#163B59]" />
        <p className="text-sm leading-relaxed text-[#183247]">{t.explanation.uncertaintyNote}</p>
      </div>

      {/* Summary Card */}
      <div className="rounded-2xl border border-[#DCE7F2] bg-[#102A43] p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A8E6B0]">
          <span>{report.title}</span>
          <span className="font-mono-tabular">
            {report.labName} · {report.reportDate}
          </span>
        </div>
        <h2 className="mt-2 font-display text-lg font-bold">{t.explanation.summaryHeading}</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#E6EFF7]">
          {lang === 'en' ? report.summaryEn : report.summaryTa}
        </p>
      </div>

      {/* Test-by-Test Bilingual Explanations */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold text-[#102A43]">
          {t.explanation.testsHeading}
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {report.tests.map((test) => {
            const isNormal = test.status === 'Within Normal Range';
            return (
              <div
                key={test.id}
                className="rounded-xl border border-[#DCE7F2] bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#102A43]">
                      {test.testName}
                    </h3>
                    <p className="text-xs text-[#718096]">
                      {test.category} · Ref: {test.refRangeText || '—'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-tabular text-sm font-bold text-[#102A43]">
                      {test.observedValueText} {test.unit}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                        isNormal
                          ? 'bg-[#DDF5E2] text-[#102A43]'
                          : test.severity === 'critical'
                            ? 'bg-red-100 text-red-900'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {test.status}
                    </span>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#183247]">
                  {lang === 'en' ? test.explanationEn : test.explanationTa}
                </p>

                <div className="rounded-lg bg-[#F3F8FC] p-3 text-xs leading-relaxed text-[#183247]">
                  <p className="font-semibold text-[#102A43]">{t.explanation.healthSignificance}</p>
                  <p className="mt-1 text-[#718096]">
                    {lang === 'en' ? test.significanceEn : test.significanceTa}
                  </p>
                </div>

                {!isNormal && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-950">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5 text-amber-700" />
                      <span>{t.explanation.possibleReasons}</span>
                    </p>
                    <p className="mt-1">
                      {lang === 'en' ? test.possibleReasonsEn : test.possibleReasonsTa}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Glossary + Doctor Discussion Questions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#163B59]" />
            <h2 className="font-display text-lg font-bold text-[#102A43]">
              {t.explanation.glossaryHeading}
            </h2>
          </div>
          <div className="mt-4 divide-y divide-[#EEF4FA]">
            {report.glossary.length === 0 ? (
              <p className="text-sm text-[#718096]">No specialized terminology entries extracted.</p>
            ) : (
              report.glossary.map((g, idx) => (
                <div key={idx} className="py-3">
                  <p className="text-sm font-bold text-[#102A43]">{g.term}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#718096]">
                    {lang === 'en' ? g.definitionEn : g.definitionTa}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-[#163B59]" />
            <h2 className="font-display text-lg font-bold text-[#102A43]">
              {t.explanation.questionsHeading}
            </h2>
          </div>
          <ul className="mt-4 space-y-3">
            {questions.map((q, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-xl border border-[#E7EFF7] bg-[#F3F8FC] p-3.5 text-sm text-[#183247]"
              >
                <span className="font-mono-tabular text-xs font-bold text-[#163B59] pt-0.5">
                  {idx + 1}.
                </span>
                <span>{q}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
