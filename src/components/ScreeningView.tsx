import { Info, ShieldCheck, UserPlus } from 'lucide-react';
import { getAgeBasedScreeningGuidance } from '../lib/screening';
import { getT } from '../lib/i18n';
import type { HealthProfile, Language } from '../shared/types';

interface ScreeningViewProps {
  profile: HealthProfile | null;
  lang: Language;
  onGoToProfile: () => void;
}

export function ScreeningView({ profile, lang, onGoToProfile }: ScreeningViewProps) {
  const t = getT(lang);
  const guidance = getAgeBasedScreeningGuidance(profile);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.screening.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.screening.subtitle}</p>
      </div>

      {/* Clear Distinction Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F2] bg-white p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#163B59]" />
        <p className="text-sm leading-relaxed text-[#183247]">{t.screening.noticeBanner}</p>
      </div>

      {!profile || profile.age === null ? (
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#DDF5E2] text-[#102A43]">
            <UserPlus className="h-6 w-6" />
          </div>
          <p className="mx-auto mt-4 max-w-md text-sm text-[#718096]">
            {t.screening.incompleteProfile}
          </p>
          <button
            type="button"
            onClick={onGoToProfile}
            className="mt-5 rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
          >
            {t.dashboard.completeProfileBtn}
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#718096]">
            <span className="font-semibold text-[#102A43]">
              {profile.fullName || (lang === 'en' ? 'Patient Profile' : 'நோயாளர் விவரம்')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {lang === 'en' ? `Age ${profile.age}` : `வயது ${profile.age}`}
            </span>
            {profile.gender && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.gender}</span>
              </>
            )}
            {profile.conditions && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.conditions}</span>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {guidance.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#DCE7F2] bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-[#718096]">
                    <span>{lang === 'en' ? item.categoryEn : item.categoryTa}</span>
                    <span className="font-semibold text-[#163B59]">
                      {lang === 'en' ? item.statusEn : item.statusTa}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-lg font-bold text-[#102A43]">
                    {lang === 'en' ? item.titleEn : item.titleTa}
                  </h2>
                  <p className="mt-3 text-sm text-[#183247]">
                    <span className="font-semibold">{t.screening.recommendedInterval}: </span>
                    {lang === 'en' ? item.intervalEn : item.intervalTa}
                  </p>
                </div>

                <div className="mt-4 border-t border-[#E7EFF7] pt-3 text-xs text-[#718096]">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#163B59]" />
                    <span>
                      {t.screening.eligibilityBasis}: {lang === 'en' ? item.basisEn : item.basisTa}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
