import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, RotateCcw } from 'lucide-react';
import { getT } from '../lib/i18n';
import type { Language, MedicalReport } from '../shared/types';

interface HealthTrackingViewProps {
  reports: MedicalReport[];
  lang: Language;
  onGoToUpload: () => void;
}

export function HealthTrackingView({
  reports,
  lang,
  onGoToUpload,
}: HealthTrackingViewProps) {
  const t = getT(lang);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filteredReports = useMemo(() => {
    return [...reports]
      .filter((r) => {
        if (dateFrom && r.reportDate < dateFrom) return false;
        if (dateTo && r.reportDate > dateTo) return false;
        return true;
      })
      .sort((a, b) => a.reportDate.localeCompare(b.reportDate));
  }, [reports, dateFrom, dateTo]);

  const numericBiomarkers = useMemo(() => {
    const map = new Map<string, string>();
    for (const rep of filteredReports) {
      for (const test of rep.tests) {
        if (test.observedValue !== null) {
          const key = test.canonicalName.toLowerCase();
          if (!map.has(key)) {
            map.set(key, test.canonicalName);
          }
        }
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [filteredReports]);

  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string>('');
  const activeMarkerKey =
    selectedMarkerKey && numericBiomarkers.some((m) => m.key === selectedMarkerKey)
      ? selectedMarkerKey
      : numericBiomarkers[0]?.key || '';

  const chartSeries = useMemo(() => {
    if (!activeMarkerKey) return [];
    const points: Array<{
      date: string;
      reportTitle: string;
      value: number;
      unit: string;
      status: string;
      refLow: number | null;
      refHigh: number | null;
    }> = [];

    for (const rep of filteredReports) {
      const match = rep.tests.find(
        (tst) => tst.canonicalName.toLowerCase() === activeMarkerKey && tst.observedValue !== null
      );
      if (match && match.observedValue !== null) {
        points.push({
          date: rep.reportDate,
          reportTitle: rep.title,
          value: match.observedValue,
          unit: match.unit,
          status: match.status,
          refLow: match.refLow,
          refHigh: match.refHigh,
        });
      }
    }
    return points;
  }, [filteredReports, activeMarkerKey]);

  const latestRefLow = chartSeries[chartSeries.length - 1]?.refLow ?? null;
  const latestRefHigh = chartSeries[chartSeries.length - 1]?.refHigh ?? null;
  const activeUnit = chartSeries[chartSeries.length - 1]?.unit || '';

  // Current vs Previous Report Comparison
  const newestFirst = [...filteredReports].reverse();
  const currentReport = newestFirst[0] || null;
  const previousReport = newestFirst[1] || null;

  const comparisonRows = useMemo(() => {
    if (!currentReport || !previousReport) return [];
    return currentReport.tests.map((curr) => {
      const prev = previousReport.tests.find(
        (p) => p.canonicalName.toLowerCase() === curr.canonicalName.toLowerCase()
      );
      const delta =
        prev && curr.observedValue !== null && prev.observedValue !== null
          ? curr.observedValue - prev.observedValue
          : null;
      return { curr, prev, delta };
    });
  }, [currentReport, previousReport]);

  const handleDownloadCsv = () => {
    const header = [
      'Report Date',
      'Report Title',
      'Lab Name',
      'Test Name',
      'Canonical Name',
      'Observed Value',
      'Unit',
      'Reference Range',
      'Status',
    ];
    const lines = [header.join(',')];
    for (const rep of filteredReports) {
      for (const tst of rep.tests) {
        const row = [
          rep.reportDate,
          `"${rep.title.replace(/"/g, '""')}"`,
          `"${rep.labName.replace(/"/g, '""')}"`,
          `"${tst.testName.replace(/"/g, '""')}"`,
          `"${tst.canonicalName.replace(/"/g, '""')}"`,
          `"${tst.observedValueText.replace(/"/g, '""')}"`,
          `"${tst.unit.replace(/"/g, '""')}"`,
          `"${tst.refRangeText.replace(/"/g, '""')}"`,
          `"${tst.status}"`,
        ];
        lines.push(row.join(','));
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medilens-health-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (reports.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-10 text-center">
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.tracking.title}</h1>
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.tracking.title}</h1>
          <p className="mt-1 text-sm text-[#718096]">{t.tracking.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#163B59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 text-[#A8E6B0]" />
          <span>{t.tracking.exportCsvBtn}</span>
        </button>
      </div>

      {/* Date Filter Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#DCE7F2] bg-white p-4 sm:grid-cols-4 sm:items-end">
        <div>
          <label className="block text-xs font-semibold text-[#183247]">
            {t.tracking.selectBiomarker}
          </label>
          <select
            value={activeMarkerKey}
            onChange={(e) => setSelectedMarkerKey(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-3 py-2 text-xs font-semibold text-[#102A43]"
          >
            {numericBiomarkers.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183247]">{t.tracking.dateFrom}</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="font-mono-tabular mt-1 w-full rounded-lg border border-[#DCE7F2] bg-white px-3 py-2 text-xs text-[#183247]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183247]">{t.tracking.dateTo}</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="font-mono-tabular mt-1 w-full rounded-lg border border-[#DCE7F2] bg-white px-3 py-2 text-xs text-[#183247]"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setDateFrom('');
            setDateTo('');
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-4 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#DDF5E2] transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.tracking.clearFilter}</span>
        </button>
      </div>

      {/* Interactive Trend Chart */}
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#102A43]">
            {numericBiomarkers.find((m) => m.key === activeMarkerKey)?.label || 'Biomarker Trend'}
            {activeUnit ? ` (${activeUnit})` : ''}
          </h2>
          <p className="font-mono-tabular text-xs text-[#718096]">
            {chartSeries.length} {chartSeries.length === 1 ? 'measurement' : 'measurements'}
          </p>
        </div>

        {chartSeries.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#718096]">
            No numeric measurements found for the selected date range.
          </p>
        ) : (
          <div className="mt-5 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 12, right: 20, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EFF7" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#718096' }} />
                <YAxis tick={{ fontSize: 12, fill: '#718096' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#102A43',
                    borderRadius: '10px',
                    border: 'none',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                {latestRefLow !== null && (
                  <ReferenceLine
                    y={latestRefLow}
                    stroke="#D97706"
                    strokeDasharray="4 4"
                    label={{ value: `Low (${latestRefLow})`, fill: '#D97706', fontSize: 11 }}
                  />
                )}
                {latestRefHigh !== null && (
                  <ReferenceLine
                    y={latestRefHigh}
                    stroke="#D97706"
                    strokeDasharray="4 4"
                    label={{ value: `High (${latestRefHigh})`, fill: '#D97706', fontSize: 11 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#102A43"
                  strokeWidth={2.5}
                  dot={{ r: 5, fill: '#A8E6B0', stroke: '#102A43', strokeWidth: 2 }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Current vs Previous Comparison Table */}
      <div className="rounded-2xl border border-[#DCE7F2] bg-white p-6">
        <h2 className="font-display text-lg font-bold text-[#102A43]">{t.tracking.compareTitle}</h2>
        {!previousReport ? (
          <p className="mt-3 text-sm text-[#718096]">
            {lang === 'en'
              ? 'Upload at least two medical reports to view side-by-side longitudinal biomarker changes.'
              : 'இரண்டு அல்லது அதற்கு மேற்பட்ட அறிக்கைகளைப் பதிவேற்றிய பிறகு ஒப்பீட்டைப் பார்க்கலாம்.'}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <p className="mb-3 text-xs text-[#718096]">
              Comparing <strong className="text-[#102A43]">{currentReport.reportDate}</strong> vs{' '}
              <strong className="text-[#102A43]">{previousReport.reportDate}</strong>
            </p>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DCE7F2] text-xs font-semibold text-[#718096]">
                  <th className="py-2.5 pr-4">Test</th>
                  <th className="py-2.5 px-4 text-right">Previous ({previousReport.reportDate})</th>
                  <th className="py-2.5 px-4 text-right">Current ({currentReport.reportDate})</th>
                  <th className="py-2.5 px-4 text-right">Change</th>
                  <th className="py-2.5 pl-4">Current Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF4FA]">
                {comparisonRows.map(({ curr, prev, delta }) => (
                  <tr key={curr.id}>
                    <td className="py-3 pr-4 font-semibold text-[#102A43]">{curr.canonicalName}</td>
                    <td className="font-mono-tabular py-3 px-4 text-right text-[#718096]">
                      {prev ? `${prev.observedValueText} ${prev.unit}` : '—'}
                    </td>
                    <td className="font-mono-tabular py-3 px-4 text-right font-bold text-[#102A43]">
                      {curr.observedValueText} {curr.unit}
                    </td>
                    <td className="font-mono-tabular py-3 px-4 text-right text-xs font-semibold">
                      {delta !== null
                        ? `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} ${curr.unit}`
                        : '—'}
                    </td>
                    <td className="py-3 pl-4 text-xs font-semibold text-[#183247]">{curr.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
