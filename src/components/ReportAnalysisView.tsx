import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MedicalScene3D } from './MedicalScene3D';
import { api } from '../lib/api';
import { getT } from '../lib/i18n';
import type { Language, MedicalReport, TestStatus } from '../shared/types';

interface ReportAnalysisViewProps {
  reports: MedicalReport[];
  selectedReportId: string | null;
  onSelectReport: (id: string | null) => void;
  onReportCreated: (report: MedicalReport) => void;
  onReportDeleted: (id: string) => void;
  onRawTextUpdated: (id: string, rawText: string) => void;
  onOpenExplanation: (reportId: string) => void;
  lang: Language;
  reducedMotion: boolean;
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXTS = ['.pdf', '.png', '.jpg', '.jpeg', '.bmp'];

export function ReportAnalysisView({
  reports,
  selectedReportId,
  onSelectReport,
  onReportCreated,
  onReportDeleted,
  onRawTextUpdated,
  onOpenExplanation,
  lang,
  reducedMotion,
}: ReportAnalysisViewProps) {
  const t = getT(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reportDate, setReportDate] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | TestStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingRaw, setEditingRaw] = useState<string | null>(null);
  const [savingRaw, setSavingRaw] = useState(false);

  const selectedReport =
    reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  const validateAndStageFile = (file: File) => {
    setError(null);
    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setError('Unsupported file format. Please choose PDF, PNG, JPG, JPEG, or BMP.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('File exceeds the 20 MB maximum upload limit.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setStagedFile(file);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) validateAndStageFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndStageFile(file);
  };

  const clearStagedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setStagedFile(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (!stagedFile) return;
    setError(null);
    setAnalyzing(true);
    setProgress(15);

    const progressTimer = window.setInterval(() => {
      setProgress((prev) => (prev < 90 ? prev + 6 : prev));
    }, 650);

    try {
      const res = await api.analyzeReport(stagedFile, reportDate, (pct) => {
        setProgress((prev) => Math.max(prev, pct));
      });
      clearInterval(progressTimer);
      setProgress(100);
      onReportCreated(res.report);
      onSelectReport(res.report.id);
      setEditingRaw(null);
      clearStagedFile();
      setReportDate('');
    } catch (err: unknown) {
      clearInterval(progressTimer);
      setProgress(0);
      setError(err instanceof Error ? err.message : 'Unable to analyze report.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteReport(id);
      onReportDeleted(id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete report.');
    }
  };

  const handleSaveRaw = async () => {
    if (!selectedReport || editingRaw === null) return;
    setSavingRaw(true);
    try {
      await api.updateRawText(selectedReport.id, editingRaw);
      onRawTextUpdated(selectedReport.id, editingRaw);
      setEditingRaw(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save OCR text.');
    } finally {
      setSavingRaw(false);
    }
  };

  const filteredTests = (selectedReport?.tests || []).filter((test) => {
    const matchesStatus = statusFilter === 'ALL' || test.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      test.testName.toLowerCase().includes(q) ||
      test.canonicalName.toLowerCase().includes(q) ||
      test.category.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.upload.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.upload.subtitle}</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Upload + 3D Scanner Split */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6 lg:col-span-8">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              dragActive
                ? 'border-[#102A43] bg-[#DDF5E2]/40'
                : 'border-[#C8D9EA] bg-[#F3F8FC]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.bmp,application/pdf,image/png,image/jpeg,image/bmp"
              onChange={handleFileChange}
              className="hidden"
            />

            {!stagedFile ? (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#102A43] text-[#A8E6B0]">
                  <FileUp className="h-6 w-6" />
                </div>
                <p className="mt-4 font-display text-base font-bold text-[#102A43]">
                  {t.upload.dropTitle}
                </p>
                <p className="mt-1 text-xs text-[#718096]">{t.upload.dropSub}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-5 rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
                >
                  {t.upload.browseBtn}
                </button>
              </>
            ) : (
              <div className="w-full space-y-4 text-left">
                <div className="flex flex-col gap-4 rounded-xl border border-[#DCE7F2] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4 min-w-0">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={stagedFile.name}
                        className="h-16 w-16 shrink-0 rounded-lg border border-[#DCE7F2] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[#102A43] text-[#A8E6B0]">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#102A43]">{stagedFile.name}</p>
                      <p className="mt-0.5 font-mono-tabular text-xs text-[#718096]">
                        {(stagedFile.size / (1024 * 1024)).toFixed(2)} MB · {stagedFile.type || 'Document'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7F2] bg-white px-3 py-2 text-xs font-semibold text-[#183247] hover:bg-[#F3F8FC] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{t.upload.replaceBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={clearStagedFile}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.upload.removeBtn}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                  <div>
                    <label className="block text-xs font-semibold text-[#183247]">
                      {t.upload.reportDateLabel}
                    </label>
                    <input
                      type="date"
                      value={reportDate}
                      onChange={(e) => setReportDate(e.target.value)}
                      className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3 py-2 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={handleAnalyze}
                    className="w-full rounded-lg bg-[#A8E6B0] px-5 py-2.5 text-sm font-bold text-[#102A43] hover:bg-[#95dc9e] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {analyzing ? t.upload.analyzingLabel : t.upload.analyzeBtn}
                  </button>
                </div>

                {analyzing && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium text-[#183247]">
                      <span>{t.upload.analyzingLabel}</span>
                      <span className="font-mono-tabular">{progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE7F2]">
                      <div
                        className="h-full bg-[#102A43] transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#DCE7F2] bg-[#102A43] p-3 lg:col-span-4">
          <MedicalScene3D
            mode="scanner"
            reducedMotion={reducedMotion}
            label="3D Optical Medical Report Scanner"
            className="min-h-[250px]"
          />
        </div>
      </div>

      {/* Report Selector Bar */}
      {reports.length > 0 && selectedReport && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-xl border border-[#DCE7F2] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-[#718096]">
                {lang === 'en' ? 'Active Report:' : 'தேர்ந்தெடுத்த அறிக்கை:'}
              </label>
              <select
                value={selectedReport.id}
                onChange={(e) => {
                  onSelectReport(e.target.value);
                  setEditingRaw(null);
                }}
                className="rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-3 py-2 text-sm font-semibold text-[#102A43] focus:outline-none"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reportDate} — {r.title} ({r.tests.length} tests)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenExplanation(selectedReport.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#102A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#A8E6B0]" />
                <span>{t.sidebar.explanation}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selectedReport.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{lang === 'en' ? 'Delete Report' : 'அறிக்கையை நீக்கு'}</span>
              </button>
            </div>
          </div>

          {/* Unreadable / Partial Quality Banner */}
          {(!selectedReport.isReadable || selectedReport.ocrQuality !== 'high') && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  {selectedReport.isReadable
                    ? 'Partial OCR Readability Notice'
                    : 'Unreadable or Non-Laboratory Document'}
                </p>
                <p className="mt-1">{selectedReport.readabilityMessage}</p>
              </div>
            </div>
          )}

          {/* Module 5: Extracted OCR Text Verification */}
          <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#102A43]">
                  {t.upload.extractedVerification}
                </h2>
                <p className="text-xs text-[#718096]">
                  {selectedReport.labName} · {selectedReport.fileName} · OCR Quality:{' '}
                  {selectedReport.ocrQuality.toUpperCase()}
                </p>
              </div>
              {editingRaw === null ? (
                <button
                  type="button"
                  onClick={() => setEditingRaw(selectedReport.rawText)}
                  className="rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-3 py-1.5 text-xs font-semibold text-[#102A43] hover:bg-[#DDF5E2] transition-colors cursor-pointer"
                >
                  {lang === 'en' ? 'Verify / Edit Extracted Text' : 'உரையை சரிபார் / திருத்து'}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRaw(null)}
                    className="rounded-lg border border-[#DCE7F2] px-3 py-1.5 text-xs font-semibold text-[#718096] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingRaw}
                    onClick={handleSaveRaw}
                    className="rounded-lg bg-[#102A43] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {savingRaw ? '...' : t.upload.saveRawTextBtn}
                  </button>
                </div>
              )}
            </div>

            {editingRaw !== null ? (
              <textarea
                rows={7}
                value={editingRaw}
                onChange={(e) => setEditingRaw(e.target.value)}
                className="font-mono-tabular mt-4 w-full rounded-xl border border-[#DCE7F2] bg-[#F3F8FC] p-4 text-xs leading-relaxed text-[#183247] focus:border-[#102A43] focus:outline-none"
              />
            ) : (
              <pre className="font-mono-tabular mt-4 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E7EFF7] bg-[#F3F8FC] p-4 text-xs leading-relaxed text-[#183247]">
                {selectedReport.rawText || 'No raw text extracted.'}
              </pre>
            )}
          </div>

          {/* Inline Executive Clinical Assessment */}
          <div className="rounded-2xl border border-[#DCE7F2] bg-[#102A43] p-6 text-white">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#A8E6B0]">
                  {t.explanation.summaryHeading}
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-white">
                  {selectedReport.title}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular rounded-md bg-[#163B59] px-3 py-1.5 text-xs font-semibold text-[#DDF5E2]">
                  {selectedReport.tests.length}{' '}
                  {lang === 'en' ? 'Parameters' : 'பரிசோதனைகள்'}
                </span>
                {selectedReport.alerts.length > 0 && (
                  <span className="font-mono-tabular rounded-md bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-200">
                    {selectedReport.alerts.length}{' '}
                    {lang === 'en' ? 'Priority Alerts' : 'முக்கிய எச்சரிக்கைகள்'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onOpenExplanation(selectedReport.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#A8E6B0] px-4 py-2 text-xs font-bold text-[#102A43] hover:bg-[#95dc9e] transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'en' ? 'Full Clinical Breakdown' : 'முழு மருத்துவ விளக்கம்'}
                  </span>
                </button>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#E6EFF7]">
              {(lang === 'en' ? selectedReport.summaryEn : selectedReport.summaryTa) ||
                selectedReport.readabilityMessage}
            </p>
          </div>

          {/* Module 6: Medical Test Analysis Table */}
          <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <h2 className="font-display text-lg font-bold text-[#102A43]">
                {t.upload.analysisTableTitle}
              </h2>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#718096]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={lang === 'en' ? 'Filter tests...' : 'சோதனை தேடு...'}
                    className="rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] py-2 pl-9 pr-3 text-xs text-[#183247] focus:border-[#102A43] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F3F8FC] p-1">
                  {(
                    [
                      ['ALL', t.upload.allResults],
                      ['Below Normal', t.upload.belowNormal],
                      ['Within Normal Range', t.upload.withinNormal],
                      ['Above Normal', t.upload.aboveNormal],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        statusFilter === val
                          ? 'bg-white text-[#102A43] shadow-xs'
                          : 'text-[#718096] hover:text-[#102A43]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTests.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#718096]">
                {lang === 'en'
                  ? 'No laboratory test rows match your filter.'
                  : 'வடிகட்டலுக்குப் பொருந்தும் சோதனை முடிவுகள் இல்லை.'}
              </p>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#DCE7F2] text-xs font-semibold text-[#718096]">
                      <th className="py-3 pr-4">Test Name</th>
                      <th className="py-3 px-4 text-right">Observed</th>
                      <th className="py-3 px-4">Unit</th>
                      <th className="py-3 px-4">Reference Range</th>
                      <th className="py-3 pl-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF4FA]">
                    {filteredTests.map((test) => {
                      const isNormal = test.status === 'Within Normal Range';
                      const isCritical = test.severity === 'critical';
                      const statusBg = isNormal
                        ? 'bg-[#DDF5E2] text-[#102A43]'
                        : isCritical
                          ? 'bg-red-100 text-red-900'
                          : 'bg-amber-100 text-amber-900';
                      return (
                        <tr key={test.id} className="hover:bg-[#F3F8FC]/70 transition-colors">
                          <td className="py-3.5 pr-4">
                            <p className="font-semibold text-[#102A43]">{test.testName}</p>
                            <p className="text-xs text-[#718096]">{test.category}</p>
                          </td>
                          <td className="font-mono-tabular py-3.5 px-4 text-right font-bold text-[#102A43]">
                            {test.observedValueText}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#718096]">
                            {test.unit || '—'}
                          </td>
                          <td className="font-mono-tabular py-3.5 px-4 text-xs text-[#183247]">
                            {test.refRangeText || '—'}
                          </td>
                          <td className="py-3.5 pl-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${statusBg}`}
                            >
                              {isNormal ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              )}
                              <span>{test.status}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
