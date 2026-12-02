import {
  Activity,
  ArrowRight,
  FileDown,
  FileSearch,
  Languages,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { MedicalScene3D } from './MedicalScene3D';
import { getT } from '../lib/i18n';
import type { Language } from '../shared/types';

interface LandingPageProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onGetStarted: () => void;
  reducedMotion: boolean;
}

export function LandingPage({
  lang,
  onChangeLang,
  onGetStarted,
  reducedMotion,
}: LandingPageProps) {
  const t = getT(lang);

  const features = [
    {
      icon: FileSearch,
      titleEn: 'OCR & PDF Biomarker Extraction',
      titleTa: 'OCR & PDF சோதனை பிரித்தெடுத்தல்',
      descEn:
        'Upload digital PDFs or scanned PNG, JPG, and BMP lab sheets up to 20 MB. MediLens preserves original report values and lets you verify extracted text.',
      descTa:
        '20 MB வரை உள்ள PDF அல்லது ஸ்கேன் செய்யப்பட்ட படங்களை பதிவேற்றி, சோதனை மதிப்புகளைப் பிரித்தெடுத்து சரிபார்க்கலாம்.',
    },
    {
      icon: Activity,
      titleEn: 'Reference Range Classification',
      titleTa: 'வரம்பு ஒப்பீட்டு பகுப்பாய்வு',
      descEn:
        'Every test is categorized into Below Normal, Within Normal Range, or Above Normal using your report’s printed laboratory ranges and age-sex context.',
      descTa:
        'உங்கள் ஆய்வக அறிக்கையின் வரம்புகளுடன் ஒப்பிட்டு சாதாரண, குறைவான அல்லது அதிகமான மதிப்புகளைத் தெளிவாகக் காட்டும்.',
    },
    {
      icon: Languages,
      titleEn: 'Bilingual English & Tamil Clarity',
      titleTa: 'தமிழ் மற்றும் ஆங்கில எளிய விளக்கம்',
      descEn:
        'Understand medical terminology, possible non-diagnostic reasons behind shifts, and tailored questions for your doctor in English or Tamil.',
      descTa:
        'மருத்துவச் சொற்கள் மற்றும் சோதனை முடிவுகளின் முக்கியத்துவத்தை எளிய தமிழ் மற்றும் ஆங்கிலத்தில் அறிந்துகொள்ளலாம்.',
    },
    {
      icon: ShieldAlert,
      titleEn: 'Priority Risk Alerts',
      titleTa: 'முன்னுரிமை ஆரோக்கிய எச்சரிக்கைகள்',
      descEn:
        'Markedly abnormal values surface immediately with clear clinical context, timely evaluation guidance, and transparent incomplete-data warnings.',
      descTa:
        'குறிப்பிடத்தக்க மாறுபாடுகள் உடனடியாக அடையாளம் காணப்பட்டு, தகுந்த மருத்துவ ஆலோசனைக்கான வழிகாட்டுதல் வழங்கப்படும்.',
    },
    {
      icon: TrendingUp,
      titleEn: 'Multi-Report Trend Tracking',
      titleTa: 'பல அறிக்கை தொடர் கண்காணிப்பு',
      descEn:
        'Store longitudinal reports, compare current versus previous results side by side, and inspect interactive biomarker charts by date range.',
      descTa:
        'பல அறிக்கைகளைச் சேமித்து முந்தைய மற்றும் தற்போதைய முடிவுகளை வரைபடங்கள் மூலம் ஒப்பிட்டுப் பார்க்கலாம்.',
    },
    {
      icon: FileDown,
      titleEn: 'Clinical PDF Summary Export',
      titleTa: 'PDF மருத்துவ சுருக்கப் பதிவிறக்கம்',
      descEn:
        'Download structured patient summaries containing profile context, extracted lab values, bilingual explanations, alerts, and doctor discussion points.',
      descTa:
        'சுயவிவரம், சோதனை மதிப்புகள், விளக்கங்கள் மற்றும் எச்சரிக்கைகளுடன் கூடிய PDF சுருக்கத்தைப் பதிவிறக்கம் செய்யலாம்.',
    },
  ];

  const steps = [
    {
      num: '01',
      titleEn: 'Create Your Health Profile',
      titleTa: 'உடல்நல சுயவிவரத்தை உருவாக்குங்கள்',
      descEn:
        'Record age, gender, medical history, medications, and allergies so screening and test context adapt to your baseline.',
      descTa: 'வயது, பாலினம், மருத்துவ வரலாறு மற்றும் மருந்துகளை பதிவு செய்யுங்கள்.',
    },
    {
      num: '02',
      titleEn: 'Upload Any Lab Report',
      titleTa: 'ஆய்வக அறிக்கையைப் பதிவேற்றுங்கள்',
      descEn:
        'Drag and drop a lab PDF or photo. Review the extracted text and verify observed numbers, units, and reference ranges.',
      descTa: 'PDF அல்லது படத்தைப் பதிவேற்றி பிரித்தெடுக்கப்பட்ட உரையைச் சரிபாருங்கள்.',
    },
    {
      num: '03',
      titleEn: 'Explore Bilingual Insights',
      titleTa: 'இருமொழி விளக்கங்களைப் பெறுங்கள்',
      descEn:
        'Read calm, jargon-free English and Tamil explanations alongside prioritized alerts and medical terminology definitions.',
      descTa: 'தமிழ் மற்றும் ஆங்கிலத்தில் தெளிவான விளக்கங்கள் மற்றும் எச்சரிக்கைகளைப் படியுங்கள்.',
    },
    {
      num: '04',
      titleEn: 'Track Trends & Prepare Questions',
      titleTa: 'போக்குகளை கண்காணித்து மருத்துவரிடம் பேசுங்கள்',
      descEn:
        'Compare longitudinal charts, review smart follow-up discussion points, and export a PDF summary for your clinician visit.',
      descTa: 'தொடர் வரைபடங்கள் மற்றும் அடுத்தகட்ட ஆலோசனைகளுடன் மருத்துவரைச் சந்தியுங்கள்.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F3F8FC] text-[#183247]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#DCE7F2] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#102A43] whitespace-nowrap shrink-0"
          >
            MediLens AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#183247]">
            <a
              href="#features"
              className="hover:text-[#102A43] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.features}
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#102A43] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.howItWorks}
            </a>
            <a
              href="#why-medilens"
              className="hover:text-[#102A43] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.whyMediLens}
            </a>
            <a
              href="#safety"
              className="hover:text-[#102A43] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.disclaimer}
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onGetStarted}
              className="rounded-lg bg-[#102A43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.getStarted}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden bg-[#102A43] text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-6 py-16 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <div className="mb-6 flex items-center justify-between gap-4">
              <p className="text-xs font-medium tracking-wide text-[#A8E6B0]">
                {lang === 'en'
                  ? 'Clinical Report Intelligence · English & தமிழ்'
                  : 'மருத்துவ அறிக்கை நுண்ணறிவு · தமிழ் & English'}
              </p>
              <div
                className="inline-flex items-center rounded-lg border border-white/15 bg-[#163B59] p-1"
                role="group"
                aria-label="Language switcher"
              >
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    lang === 'en'
                      ? 'bg-[#A8E6B0] text-[#102A43]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('ta')}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    lang === 'ta'
                      ? 'bg-[#A8E6B0] text-[#102A43]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  தமிழ்
                </button>
              </div>
            </div>

            <h1 className="font-display text-balance text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              {t.hero.heading}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D8E5F0] sm:text-lg">
              {t.hero.subtitle}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-lg bg-[#A8E6B0] px-6 py-3 text-sm font-bold text-[#102A43] hover:bg-[#95dc9e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.hero.primaryCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-[#163B59] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1e4b70] transition-colors whitespace-nowrap shrink-0"
              >
                {t.hero.secondaryCta}
              </a>
            </div>

            <p className="mt-6 text-xs leading-relaxed text-[#A0B6C8]">
              {t.hero.disclaimerNote}
            </p>
          </div>

          <div className="flex min-h-[380px] items-center justify-center rounded-2xl border border-white/10 bg-[#163B59]/70 p-2 lg:col-span-6 lg:min-h-[460px]">
            <MedicalScene3D
              mode="hero"
              reducedMotion={reducedMotion}
              label="3D DNA Helix, Floating Medical Report, and Heartbeat Waveform"
              className="h-full min-h-[360px]"
            />
          </div>
        </div>
      </section>

      {/* Key Metrics Strip */}
      <section className="border-b border-[#DCE7F2] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-6 py-8 md:grid-cols-4">
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-[#102A43]">20 MB</p>
            <p className="mt-1 text-sm text-[#718096]">
              {lang === 'en' ? 'PDF, PNG, JPG & BMP Support' : 'PDF, PNG, JPG & BMP ஆதரவு'}
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-[#102A43]">2</p>
            <p className="mt-1 text-sm text-[#718096]">
              {lang === 'en' ? 'Full Bilingual Support (EN / TA)' : 'முழு இருமொழி ஆதரவு (EN / TA)'}
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-[#102A43]">10</p>
            <p className="mt-1 text-sm text-[#718096]">
              {lang === 'en' ? 'Integrated Clinical Modules' : 'ஒருங்கிணைந்த மருத்துவ தொகுதிகள்'}
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-[#102A43]">100%</p>
            <p className="mt-1 text-sm text-[#718096]">
              {lang === 'en' ? 'User-Isolated Private Records' : 'தனிப்பட்ட தரவுப் பாதுகாப்பு'}
            </p>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-balance text-3xl font-bold tracking-tight text-[#102A43]">
            {t.landing.featuresTitle}
          </h2>
          <p className="mt-3 text-base text-[#718096]">{t.landing.featuresSubtitle}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.titleEn}
                className="rounded-xl border border-[#DCE7F2] bg-white p-6 shadow-[0_1px_3px_rgba(16,42,67,0.05)] transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#DDF5E2] text-[#102A43]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-[#102A43]">
                  {lang === 'en' ? feat.titleEn : feat.titleTa}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#718096]">
                  {lang === 'en' ? feat.descEn : feat.descTa}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works + Clinical Visual Split */}
      <section id="how-it-works" className="border-y border-[#DCE7F2] bg-white py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-12 px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-balance text-3xl font-bold tracking-tight text-[#102A43]">
              {t.landing.howTitle}
            </h2>
            <p className="mt-3 text-base text-[#718096]">{t.landing.howSubtitle}</p>

            <div className="mt-8 divide-y divide-[#E7EFF7] border-t border-b border-[#E7EFF7]">
              {steps.map((step) => (
                <div key={step.num} className="flex items-start gap-5 py-5">
                  <span className="font-mono-tabular text-sm font-bold text-[#163B59] pt-0.5">
                    {step.num}.
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#102A43]">
                      {lang === 'en' ? step.titleEn : step.titleTa}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#718096]">
                      {lang === 'en' ? step.descEn : step.descTa}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <div className="relative flex-1 overflow-hidden rounded-2xl border border-[#DCE7F2] bg-gradient-to-br from-[#102A43] to-[#163B59] min-h-[260px]">
              <img
                src="/src/assets/images/doctor_consultation_review_1796190987474.jpg"
                alt="Physician and patient reviewing laboratory trends together"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="rounded-xl border border-[#DCE7F2] bg-[#F3F8FC] p-5">
              <p className="text-sm font-semibold text-[#102A43]">
                {lang === 'en'
                  ? 'Built to prepare you for the consultation room'
                  : 'மருத்துவர் ஆலோசனைக்கு உங்களைத் தயார்படுத்த வடிவமைக்கப்பட்டது'}
              </p>
              <p className="mt-1 text-sm text-[#718096]">
                {lang === 'en'
                  ? 'Every report delivers structured clinical interpretations and targeted questions to review directly with your physician.'
                  : 'ஒவ்வொரு அறிக்கையும் மருத்துவரிடம் கேட்க வேண்டிய பயனுள்ள கேள்விகளுடன் வருகிறது.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose MediLens AI */}
      <section id="why-medilens" className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="relative overflow-hidden rounded-2xl border border-[#DCE7F2] bg-gradient-to-br from-[#DDF5E2] to-[#F3F8FC] lg:col-span-6 min-h-[320px]">
            <img
              src="/src/assets/images/clinical_lab_architecture_1796190987334.jpg"
              alt="Modern clinical diagnostic laboratory architecture"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-col justify-center lg:col-span-6">
            <h2 className="font-display text-balance text-3xl font-bold tracking-tight text-[#102A43]">
              {t.landing.whyTitle}
            </h2>
            <p className="mt-3 text-base text-[#718096]">{t.landing.whySubtitle}</p>

            <div className="mt-8 space-y-5">
              <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
                <h3 className="font-display text-base font-bold text-[#102A43]">
                  {lang === 'en'
                    ? 'No Diagnostic Overreach or False Reassurance'
                    : 'தவறான உறுதிமொழிகள் இல்லாத வெளிப்படையான தகவல்'}
                </h3>
                <p className="mt-1.5 text-sm text-[#718096]">
                  {lang === 'en'
                    ? 'When a scan is blurry or incomplete, MediLens explicitly notifies you rather than guessing missing biomarkers.'
                    : 'அறிக்கை தெளிவாக இல்லாத போது தவறான தகவல்களைக் கணிக்காமல் வெளிப்படையாகத் தெரிவிக்கும்.'}
                </p>
              </div>
              <div className="rounded-xl border border-[#DCE7F2] bg-white p-5">
                <h3 className="font-display text-base font-bold text-[#102A43]">
                  {lang === 'en'
                    ? 'Private Account & Report Ownership'
                    : 'தனிப்பட்ட கணக்கு மற்றும் தரவு உரிமை'}
                </h3>
                <p className="mt-1.5 text-sm text-[#718096]">
                  {lang === 'en'
                    ? 'Protected server-side processing, isolated user records, and one-click deletion of uploaded reports or your entire account.'
                    : 'பாதுகாப்பான தரவு சேமிப்பு மற்றும் எப்போது வேண்டுமானாலும் உங்கள் அறிக்கைகளை நீக்கும் வசதி.'}
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-6 py-3 text-sm font-semibold text-white hover:bg-[#163B59] transition-colors cursor-pointer"
                >
                  <span>{t.nav.getStarted}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Healthcare Disclaimer */}
      <section id="safety" className="mx-auto max-w-7xl px-6 pb-16">
        <div className="rounded-2xl border border-[#DCE7F2] bg-white p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DDF5E2] text-[#102A43]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#102A43]">
                {t.landing.disclaimerTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#718096]">
                {t.landing.disclaimerBody}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DCE7F2] bg-[#102A43] text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-bold">MediLens AI</p>
            <p className="mt-1 text-xs text-[#A0B6C8]">{t.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#D8E5F0]">
            <a href="#features" className="hover:text-[#A8E6B0] transition-colors">
              {t.nav.features}
            </a>
            <a href="#how-it-works" className="hover:text-[#A8E6B0] transition-colors">
              {t.nav.howItWorks}
            </a>
            <a href="#safety" className="hover:text-[#A8E6B0] transition-colors">
              {t.nav.disclaimer}
            </a>
            <button
              type="button"
              onClick={onGetStarted}
              className="font-semibold text-[#A8E6B0] hover:underline cursor-pointer"
            >
              {t.nav.signIn}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
