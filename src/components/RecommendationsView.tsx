import { useState, type FormEvent } from 'react';
import { Bookmark, BookmarkCheck, Info, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { getT } from '../lib/i18n';
import type { Language, SmartRecommendation } from '../shared/types';

interface RecommendationsViewProps {
  recommendations: SmartRecommendation[];
  onUpdated: (list: SmartRecommendation[]) => void;
  lang: Language;
}

export function RecommendationsView({
  recommendations,
  onUpdated,
  lang,
}: RecommendationsViewProps) {
  const t = getT(lang);
  const [symptoms, setSymptoms] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    try {
      const res = await api.generateRecommendations(symptoms);
      onUpdated(res.recommendations);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate recommendations.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleSave = async (rec: SmartRecommendation) => {
    try {
      const res = await api.toggleSaveRecommendation(rec.id, !rec.saved);
      onUpdated(
        recommendations.map((item) =>
          item.id === rec.id ? { ...item, saved: res.saved } : item
        )
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update bookmark.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteRecommendation(id);
      onUpdated(recommendations.filter((item) => item.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove suggestion.');
    }
  };

  const savedRecs = recommendations.filter((r) => r.saved);
  const activeRecs = recommendations.filter((r) => !r.saved);

  const renderCard = (rec: SmartRecommendation) => {
    const priorityStyles =
      rec.priority === 'High Priority'
        ? 'bg-red-100 text-red-900'
        : rec.priority === 'Moderate Priority'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-[#DDF5E2] text-[#102A43]';

    return (
      <div
        key={rec.id}
        className="flex flex-col justify-between rounded-xl border border-[#DCE7F2] bg-white p-5 space-y-4"
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#102A43]">{rec.testName}</h3>
            <span className={`rounded px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${priorityStyles}`}>
              {rec.priority}
            </span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-[#183247]">
            {lang === 'en' ? rec.rationaleEn : rec.rationaleTa}
          </p>
          <div className="mt-3 rounded-lg bg-[#F3F8FC] p-3 text-xs leading-relaxed text-[#718096]">
            <span className="font-semibold text-[#102A43]">
              {lang === 'en' ? 'Doctor Discussion Point: ' : 'மருத்துவர் ஆலோசனைக் குறிப்பு: '}
            </span>
            {lang === 'en' ? rec.discussionPointsEn : rec.discussionPointsTa}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#EEF4FA] pt-3">
          <button
            type="button"
            onClick={() => handleToggleSave(rec)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              rec.saved
                ? 'bg-[#DDF5E2] text-[#102A43]'
                : 'border border-[#DCE7F2] bg-white text-[#183247] hover:bg-[#F3F8FC]'
            }`}
          >
            {rec.saved ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            <span>{rec.saved ? t.recommendations.savedBtn : t.recommendations.saveBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => handleDelete(rec.id)}
            aria-label="Delete recommendation"
            className="rounded-lg p-1.5 text-[#718096] hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.recommendations.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.recommendations.subtitle}</p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F2] bg-white p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#163B59]" />
        <p className="text-sm leading-relaxed text-[#183247]">{t.recommendations.disclaimer}</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleGenerate} className="rounded-2xl border border-[#DCE7F2] bg-white p-6 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#183247]">
            {t.recommendations.symptomsLabel}
          </label>
          <textarea
            rows={3}
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder={t.recommendations.symptomsPlaceholder}
            className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[#A8E6B0]" />
            <span>
              {generating ? t.recommendations.generatingBtn : t.recommendations.generateBtn}
            </span>
          </button>
        </div>
      </form>

      {activeRecs.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{activeRecs.map(renderCard)}</div>
      )}

      {savedRecs.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-[#102A43]">
            {t.recommendations.savedSection}
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{savedRecs.map(renderCard)}</div>
        </div>
      )}
    </div>
  );
}
