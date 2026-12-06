import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { HealthProfile } from '../shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    ''
  ).trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in server environment secrets. Add GEMINI_API_KEY in AI Studio Settings > Secrets, or in Vercel Project Settings > Environment Variables and redeploy.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    const nestedMsg = parsed?.error?.message || parsed?.message;
    if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
      return nestedMsg.trim();
    }
  } catch {
    // raw is not pure JSON; continue
  }
  return raw;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
  let lastError: unknown;
  const startedAt = Date.now();

  for (const model of modelsToTry) {
    const isGemini4 = model.startsWith('gemini-4');
    const baseConfig = params.config ?? {};
    const requestConfig = isGemini4
      ? {
          ...baseConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        }
      : {
          ...baseConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        };

    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0 && Date.now() - startedAt > 5500) {
        break;
      }
      try {
        return await ai.models.generateContent({
          ...params,
          model,
          config: requestConfig,
        });
      } catch (err: unknown) {
        lastError = err;
        const msg = extractReadableErrorMessage(err).toLowerCase();
        const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
        const isNotFound =
          raw.includes('404') || raw.includes('not_found') || msg.includes('is not found');
        const isTransient =
          raw.includes('503') ||
          raw.includes('unavailable') ||
          raw.includes('500') ||
          raw.includes('429') ||
          raw.includes('timeout') ||
          raw.includes('timed out') ||
          msg.includes('high demand') ||
          msg.includes('try again later') ||
          msg.includes('overloaded');

        if (isNotFound) {
          break;
        }
        if (isTransient && attempt === 0 && Date.now() - startedAt < 4500) {
          await sleep(450);
          continue;
        }
        if (!isTransient) {
          throw new Error(extractReadableErrorMessage(err));
        }
      }
    }
  }

  const cleanErr = extractReadableErrorMessage(lastError);
  if (/timeout|timed out|504|aborted/i.test(cleanErr)) {
    throw new Error('The report analysis timed out. Please try again.');
  }
  throw new Error(
    cleanErr || 'Clinical AI analysis service is temporarily busy. Please try again.'
  );
}

function parseCleanJson<T>(raw: string | undefined, fallback: string): T {
  const cleaned = (raw ?? fallback)
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export interface AnalyzedTestOutput {
  testName: string;
  canonicalName: string;
  category: string;
  observedValue: number | null;
  observedValueText: string;
  unit: string;
  refLow: number | null;
  refHigh: number | null;
  refRangeText: string;
  status: 'Below Normal' | 'Within Normal Range' | 'Above Normal' | 'Indeterminate';
  severity: 'normal' | 'warning' | 'critical';
  explanationEn: string;
  explanationTa: string;
  possibleReasonsEn: string;
  possibleReasonsTa: string;
  significanceEn: string;
  significanceTa: string;
}

export interface AnalyzedReportOutput {
  isReadable: boolean;
  ocrQuality: 'high' | 'partial' | 'unreadable';
  readabilityMessage: string;
  reportTitle: string;
  labName: string;
  reportDate: string;
  rawText: string;
  summaryEn: string;
  summaryTa: string;
  glossary: Array<{ term: string; definitionEn: string; definitionTa: string }>;
  doctorQuestionsEn: string[];
  doctorQuestionsTa: string[];
  alerts: Array<{
    testName: string;
    severity: 'warning' | 'critical';
    titleEn: string;
    titleTa: string;
    reasonEn: string;
    reasonTa: string;
    actionEn: string;
    actionTa: string;
  }>;
  tests: AnalyzedTestOutput[];
}

// --- Deterministic Biomarker Knowledge & Text Parser ---

interface ClinicalMeta {
  canonicalName: string;
  category: string;
  explanationEn: string;
  explanationTa: string;
  significanceEn: string;
  significanceTa: string;
  lowReasonsEn: string;
  lowReasonsTa: string;
  highReasonsEn: string;
  highReasonsTa: string;
}

const CLINICAL_DICTIONARY: Array<{ match: RegExp; meta: ClinicalMeta }> = [
  {
    match: /^(?:hb|hemoglobin|haemoglobin)\b/i,
    meta: {
      canonicalName: 'Hemoglobin',
      category: 'Complete Blood Count (CBC)',
      explanationEn: 'Measures the oxygen-carrying protein inside red blood cells.',
      explanationTa: 'இரத்த சிவப்பணுக்களில் ஆக்சிஜனைச் சுமந்து செல்லும் புரத அளவை அளவிடுகிறது.',
      significanceEn: 'Key indicator of oxygen transport capacity and anemia screening.',
      significanceTa: 'உடலில் ஆக்சிஜன் விநியோகம் மற்றும் இரத்த சோகையை மதிப்பிடும் முக்கிய அளவீடு.',
      lowReasonsEn: 'Iron, vitamin B12, or folate deficiency, chronic blood loss, or reduced marrow production.',
      lowReasonsTa: 'இரும்புச்சத்து, பி12 அல்லது ஃபோலேட் குறைபாடு அல்லது நாள்பட்ட இரத்த இழப்பு.',
      highReasonsEn: 'Dehydration (hemoconcentration), high altitude exposure, smoking, or polycythemia.',
      highReasonsTa: 'நீர்ச்சத்துக் குறைபாடு, புகைப்பிடித்தல் அல்லது அதிக சிவப்பணு உற்பத்தி.',
    },
  },
  {
    match: /(?:total\s*wbc|wbc\s*count|tlc|total\s*leuk|total\s*leuc|white\s*blood)/i,
    meta: {
      canonicalName: 'Total WBC Count',
      category: 'Complete Blood Count (CBC)',
      explanationEn: 'Counts total circulating white blood cells responsible for immune defense.',
      explanationTa: 'நோய் எதிர்ப்பு சக்திக்கு உதவும் மொத்த இரத்த வெள்ளையணுக்களின் எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Reflects acute infection, inflammatory response, or bone marrow suppression.',
      significanceTa: 'தொற்று, வீக்கம் அல்லது எலும்பு மஜ்ஜை செயல்பாட்டைக் குறிக்கிறது.',
      lowReasonsEn: 'Viral infections, bone marrow suppression, medication effects, or nutritional deficiencies.',
      lowReasonsTa: 'வைரஸ் தொற்று, மருந்து தாக்கம் அல்லது ஊட்டச்சத்துக் குறைபாடு.',
      highReasonsEn: 'Bacterial infection, acute inflammation, physiological stress, or corticosteroid use.',
      highReasonsTa: 'பாக்டீரியா தொற்று, உடல் வீக்கம், மன அழுத்தம் அல்லது ஸ்டீராய்டு மருந்துகள்.',
    },
  },
  {
    match: /(?:abs(?:olute)?\s*neutrophil|\banc\b)/i,
    meta: {
      canonicalName: 'Absolute Neutrophil Count',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Measures the exact concentration of neutrophils circulating per volume of blood.',
      explanationTa: 'இரத்தத்தில் உள்ள நியூட்ரோபில் அணுக்களின் துல்லியமான எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Primary marker of frontline defense against bacterial infections.',
      significanceTa: 'பாக்டீரியா தொற்றுகளுக்கு எதிரான முக்கிய நோய் எதிர்ப்பு சக்தியைக் காட்டுகிறது.',
      lowReasonsEn: 'Viral suppression, medication toxicity, autoimmune destruction, or marrow stress.',
      lowReasonsTa: 'வைரஸ் தொற்று, மருந்து பக்கவிளைவு அல்லது எலும்பு மஜ்ஜை அழுத்தம்.',
      highReasonsEn: 'Acute bacterial infection, tissue inflammation, steroid therapy, or physical stress.',
      highReasonsTa: 'கடுமையான பாக்டீரியா தொற்று, வீக்கம் அல்லது உடல் அழுத்தம்.',
    },
  },
  {
    match: /\bneutrophil|polymorph/i,
    meta: {
      canonicalName: 'Neutrophils',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Percentage of white blood cells specialized in rapid bacterial clearance.',
      explanationTa: 'பாக்டீரியாக்களை விரைந்து எதிர்க்கும் வெள்ளையணுக்களின் சதவீதத்தைக் காட்டுகிறது.',
      significanceEn: 'Helps distinguish bacterial from viral or allergic immune patterns.',
      significanceTa: 'பாக்டீரியா மற்றும் வைரஸ் தொற்றுகளை வேறுபடுத்த உதவுகிறது.',
      lowReasonsEn: 'Viral illness, severe infection exhaustion, or drug-induced neutropenia.',
      lowReasonsTa: 'வைரஸ் காய்ச்சல் அல்லது மருந்துகளால் ஏற்படும் குறைவு.',
      highReasonsEn: 'Acute bacterial infection, inflammation, recent surgery, or stress response.',
      highReasonsTa: 'பாக்டீரியா தொற்று, உடல் வீக்கம் அல்லது அறுவை சிகிச்சைக்குப் பிந்தைய நிலை.',
    },
  },
  {
    match: /(?:abs(?:olute)?\s*lymphocyte|\balc\b)/i,
    meta: {
      canonicalName: 'Absolute Lymphocyte Count',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Quantifies circulating T-cells, B-cells, and natural killer lymphocytes.',
      explanationTa: 'இரத்தத்தில் உள்ள லிம்போசைட் அணுக்களின் மொத்த எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Evaluates adaptive viral immunity and cellular immune reserve.',
      significanceTa: 'வைரஸ் எதிர்ப்பு மற்றும் நீண்டகால நோய் எதிர்ப்பு சக்தியை மதிப்பிடுகிறது.',
      lowReasonsEn: 'Acute stress, corticosteroid use, severe acute illness, or immune depletion.',
      lowReasonsTa: 'உடல் அழுத்தம், ஸ்டீராய்டு மருந்துகள் அல்லது கடுமையான தொற்று.',
      highReasonsEn: 'Viral infection recovery, pertussis, chronic inflammation, or lymphoproliferative states.',
      highReasonsTa: 'வைரஸ் தொற்று அல்லது நாள்பட்ட அழற்சி நிலை.',
    },
  },
  {
    match: /\blymphocyte/i,
    meta: {
      canonicalName: 'Lymphocytes',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Proportion of white blood cells coordinating viral defense and antibody memory.',
      explanationTa: 'வைரஸ் தொற்று மற்றும் ஆன்டிபாடி எதிர்ப்பு சக்தியை நிர்வகிக்கும் அணுக்களின் சதவீதம்.',
      significanceEn: 'Supports evaluation of viral infections and relative differential shifts.',
      significanceTa: 'வைரஸ் தொற்று மற்றும் வெள்ளையணு மாறுபாடுகளை மதிப்பிட உதவுகிறது.',
      lowReasonsEn: 'Relative neutrophil predominance, acute physiological stress, or steroid use.',
      lowReasonsTa: 'நியூட்ரோபில் அதிகரிப்பு, உடல் அழுத்தம் அல்லது ஸ்டீராய்டு மருந்துகள்.',
      highReasonsEn: 'Viral infections, post-infectious recovery, or chronic inflammatory conditions.',
      highReasonsTa: 'வைரஸ் தொற்று அல்லது நாள்பட்ட அழற்சி.',
    },
  },
  {
    match: /(?:abs(?:olute)?\s*eosinophil|\baec\b)/i,
    meta: {
      canonicalName: 'Absolute Eosinophil Count',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Measures exact eosinophil concentration linked to allergic and parasitic responses.',
      explanationTa: 'ஒவ்வாமை மற்றும் ஒட்டுண்ணி தொற்றுகளுடன் தொடர்புடைய ஈசினோபில் எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Direct indicator of allergic reactivity, asthma activity, or parasitic exposure.',
      significanceTa: 'ஒவ்வாமை, ஆஸ்துமா அல்லது ஒட்டுண்ணி தொற்றைக் கண்டறிய உதவுகிறது.',
      lowReasonsEn: 'Acute stress or corticosteroid therapy; low counts are rarely clinically concerning.',
      lowReasonsTa: 'மன அழுத்தம் அல்லது ஸ்டீராய்டு மருந்துகள்; பொதுவாக கவலைக்குரியதல்ல.',
      highReasonsEn: 'Allergic rhinitis, asthma, drug hypersensitivity, eczema, or parasitic infection.',
      highReasonsTa: 'ஒவ்வாமை, ஆஸ்துமா, தோல் அலர்ஜி அல்லது குடல் புழு தொற்று.',
    },
  },
  {
    match: /\beosinophil/i,
    meta: {
      canonicalName: 'Eosinophils',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Percentage of white blood cells mediating allergic and parasitic reactions.',
      explanationTa: 'ஒவ்வாமை மற்றும் ஒட்டுண்ணி எதிர்ப்பு செயல்பாட்டில் பங்குபெறும் வெள்ளையணுக்களின் சதவீதம்.',
      significanceEn: 'Screens for hypersensitivity states, airway allergies, and helminth infections.',
      significanceTa: 'ஒவ்வாமை நிலைகள் மற்றும் ஒட்டுண்ணி தொற்றுகளை மதிப்பிடுகிறது.',
      lowReasonsEn: 'Acute stress response or steroid use; generally clinically benign.',
      lowReasonsTa: 'ஸ்டீராய்டு மருந்துகள் அல்லது உடல் அழுத்தம்.',
      highReasonsEn: 'Seasonal allergies, asthma, medication reactions, or parasitic infestation.',
      highReasonsTa: 'ஒவ்வாமை, ஆஸ்துமா, மருந்து அலர்ஜி அல்லது ஒட்டுண்ணி தொற்று.',
    },
  },
  {
    match: /(?:abs(?:olute)?\s*monocyte|\bamc\b)/i,
    meta: {
      canonicalName: 'Absolute Monocyte Count',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Quantifies circulating monocytes that clear cellular debris and chronic pathogens.',
      explanationTa: 'நாள்பட்ட தொற்றுகள் மற்றும் கழிவுகளை அகற்றும் மோனோசைட் எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Tracks recovery phase of infections and chronic inflammatory activity.',
      significanceTa: 'தொற்று மீட்சி மற்றும் நாள்பட்ட வீக்கத்தைக் கண்காணிக்க உதவுகிறது.',
      lowReasonsEn: 'Bone marrow suppression or acute stress; mild dips are often transient.',
      lowReasonsTa: 'எலும்பு மஜ்ஜை அழுத்தம் அல்லது தற்காலிக மாறுபாடு.',
      highReasonsEn: 'Chronic inflammation, recovering bacterial/viral infection, or autoimmune disorders.',
      highReasonsTa: 'நாள்பட்ட வீக்கம் அல்லது தொற்றிலிருந்து மீளும் நிலை.',
    },
  },
  {
    match: /\bmonocyte/i,
    meta: {
      canonicalName: 'Monocytes',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Percentage of scavenger immune cells involved in tissue cleanup and chronic defense.',
      explanationTa: 'திசு சுத்திகரிப்பு மற்றும் நாள்பட்ட எதிர்ப்பு சக்தியில் பங்குபெறும் அணுக்களின் சதவீதம்.',
      significanceEn: 'Reflects subacute or resolving inflammation and immune turnover.',
      significanceTa: 'நாள்பட்ட அழற்சி மற்றும் நோய் எதிர்ப்பு சக்தி செயல்பாட்டைக் காட்டுகிறது.',
      lowReasonsEn: 'Mild bone marrow suppression or relative elevation of other white cell lines.',
      lowReasonsTa: 'மற்ற வெள்ளையணு வகைகளின் ஒப்பீட்டு அதிகரிப்பு.',
      highReasonsEn: 'Resolving infection, tuberculosis, inflammatory bowel disease, or autoimmune activity.',
      highReasonsTa: 'மீளும் தொற்றுகள், நாள்பட்ட அழற்சி அல்லது தன்னுடல் தாக்க நிலைகள்.',
    },
  },
  {
    match: /(?:abs(?:olute)?\s*basophil|\babc\b)/i,
    meta: {
      canonicalName: 'Absolute Basophil Count',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Measures exact circulating basophil count involved in histamine-mediated reactions.',
      explanationTa: 'ஹிஸ்டமின் ஒவ்வாமை எதிர்வினைகளில் பங்குபெறும் பேசோபில் எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Zero or minimal circulating counts are normal in healthy adults.',
      significanceTa: 'ஆரோக்கியமானவர்களில் மிகக் குறைந்த அளவில் இருப்பது இயல்பானது.',
      lowReasonsEn: 'Low or zero basophils are normal physiological findings.',
      lowReasonsTa: 'பேசோபில் குறைவாக இருப்பது சாதாரணமானது.',
      highReasonsEn: 'Chronic allergic inflammation, hypothyroidism, or myeloproliferative conditions.',
      highReasonsTa: 'நாள்பட்ட ஒவ்வாமை, தைராய்டு குறைபாடு அல்லது எலும்பு மஜ்ஜை நிலைகள்.',
    },
  },
  {
    match: /\bbasophil/i,
    meta: {
      canonicalName: 'Basophils',
      category: 'Differential Leukocyte Count',
      explanationEn: 'Least abundant white cell subtype involved in hypersensitivity and histamine signaling.',
      explanationTa: 'ஒவ்வாமை மற்றும் ஹிஸ்டமின் வெளியீட்டில் பங்குபெறும் வெள்ளையணு வகை.',
      significanceEn: 'Helps screen for chronic allergic or hematologic proliferation when elevated.',
      significanceTa: 'நாள்பட்ட ஒவ்வாமை மற்றும் இரத்த அணு மாறுபாடுகளை மதிப்பிடுகிறது.',
      lowReasonsEn: 'Low values are physiologically normal.',
      lowReasonsTa: 'குறைந்த மதிப்புகள் இயல்பானவை.',
      highReasonsEn: 'Persistent allergy, ulcerative colitis, hypothyroidism, or marrow disorders.',
      highReasonsTa: 'தொடர் ஒவ்வாமை, ஹைப்போதைராய்டிசம் அல்லது எலும்பு மஜ்ஜை நிலை.',
    },
  },
  {
    match: /^(?:rbc|red\s*blood\s*cell|erythrocyte)/i,
    meta: {
      canonicalName: 'RBC Count',
      category: 'Red Cell Indices',
      explanationEn: 'Counts red blood cells delivering oxygen from lungs to peripheral tissues.',
      explanationTa: 'நுரையீரலில் இருந்து திசுக்களுக்கு ஆக்சிஜன் கொண்டு செல்லும் சிவப்பணு எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Core hematologic parameter evaluated alongside Hemoglobin and Hematocrit.',
      significanceTa: 'ஹீமோகுளோபின் மற்றும் ஹெமாடோக்ரிட் உடன் சேர்த்து இரத்த ஆரோக்கியத்தைக் காட்டுகிறது.',
      lowReasonsEn: 'Nutritional anemia, acute or chronic blood loss, kidney disease, or marrow suppression.',
      lowReasonsTa: 'ஊட்டச்சத்து இரத்த சோகை, இரத்த இழப்பு அல்லது சிறுநீரக செயல்பாட்டுக் குறைவு.',
      highReasonsEn: 'Dehydration, chronic hypoxia, smoking, or primary polycythemia.',
      highReasonsTa: 'நீர்ச்சத்துக் குறைபாடு, புகைப்பிடித்தல் அல்லது அதிக சிவப்பணு உற்பத்தி.',
    },
  },
  {
    match: /^(?:hct|pcv|hematocrit|haematocrit|packed\s*cell)/i,
    meta: {
      canonicalName: 'Hematocrit (HCT / PCV)',
      category: 'Red Cell Indices',
      explanationEn: 'Percentage of total blood volume occupied by red blood cells.',
      explanationTa: 'மொத்த இரத்த அளவில் சிவப்பணுக்கள் ஆக்கிரமித்துள்ள சதவீதத்தைக் குறிக்கிறது.',
      significanceEn: 'Assesses anemia severity, blood concentration, and hydration status.',
      significanceTa: 'இரத்த சோகையின் தீவிரம் மற்றும் நீர்ச்சத்து நிலையை மதிப்பிடுகிறது.',
      lowReasonsEn: 'Anemia, recent fluid overload, nutritional deficiency, or blood loss.',
      lowReasonsTa: 'இரத்த சோகை, ஊட்டச்சத்துக் குறைபாடு அல்லது இரத்த இழப்பு.',
      highReasonsEn: 'Dehydration, high-altitude adaptation, smoking, or erythrocytosis.',
      highReasonsTa: 'நீர்ச்சத்துக் குறைபாடு, புகைப்பிடித்தல் அல்லது அதிக சிவப்பணு அடர்த்தி.',
    },
  },
  {
    match: /^(?:mcv|mean\s*corpuscular\s*volume)/i,
    meta: {
      canonicalName: 'MCV',
      category: 'Red Cell Indices',
      explanationEn: 'Measures the average size (volume) of individual red blood cells in femtoliters.',
      explanationTa: 'ஒவ்வொரு இரத்த சிவப்பணுவின் சராசரி அளவை (fL) அளவிடுகிறது.',
      significanceEn: 'Primary index used to classify anemia morphology (Microcytic < 80, Normocytic 80–100, Macrocytic > 100).',
      significanceTa: 'இரத்த சோகையின் வகையை (மைக்ரோசைடிக் <80, நார்மோசைடிக் 80–100, மேக்ரோசைடிக் >100) தீர்மானிக்கிறது.',
      lowReasonsEn: 'Iron deficiency, thalassemia trait, or chronic disease restricting hemoglobin synthesis.',
      lowReasonsTa: 'இரும்புச்சத்துக் குறைபாடு அல்லது தலசீமியா பண்பு.',
      highReasonsEn: 'Vitamin B12 or folate deficiency, liver disease, alcohol intake, or hypothyroidism.',
      highReasonsTa: 'வைட்டமின் பி12 அல்லது ஃபோலேட் குறைபாடு, கல்லீரல் பாதிப்பு அல்லது தைராய்டு குறைபாடு.',
    },
  },
  {
    match: /^(?:mch\b|mean\s*corpuscular\s*h(?:ae|e)moglobin\b(?!\s*conc))/i,
    meta: {
      canonicalName: 'MCH',
      category: 'Red Cell Indices',
      explanationEn: 'Calculates average weight of hemoglobin carried per red blood cell.',
      explanationTa: 'ஒரு சிவப்பணுவில் உள்ள சராசரி ஹீமோகுளோபின் அளவை (pg) கணக்கிடுகிறது.',
      significanceEn: 'Correlates closely with MCV to confirm hypochromic or normochromic red cells.',
      significanceTa: 'சிவப்பணுக்களில் ஹீமோகுளோபின் நிறைவை உறுதிப்படுத்த உதவுகிறது.',
      lowReasonsEn: 'Iron deficiency anemia, thalassemia trait, or chronic inflammatory anemia.',
      lowReasonsTa: 'இரும்புச்சத்துக் குறைபாடு அல்லது தலசீமியா.',
      highReasonsEn: 'Macrocytic red cells due to vitamin B12 or folate deficiency.',
      highReasonsTa: 'பி12 அல்லது ஃபோலேட் குறைபாட்டால் சிவப்பணுக்கள் பெரிதாகுதல்.',
    },
  },
  {
    match: /^(?:mchc|mean\s*corpuscular\s*h(?:ae|e)moglobin\s*conc)/i,
    meta: {
      canonicalName: 'MCHC',
      category: 'Red Cell Indices',
      explanationEn: 'Measures average hemoglobin concentration inside a given volume of red blood cells.',
      explanationTa: 'சிவப்பணுக்களுக்குள் உள்ள ஹீமோகுளோபின் செறிவை அளவிடுகிறது.',
      significanceEn: 'Indicates whether red cells have normal (normochromic) or pale (hypochromic) hemoglobin saturation.',
      significanceTa: 'சிவப்பணுக்களின் நிறமி செறிவு சாதாரணமாக உள்ளதா என்பதைக் காட்டுகிறது.',
      lowReasonsEn: 'Iron deficiency, thalassemia, or sideroblastic anemia.',
      lowReasonsTa: 'இரும்புச்சத்துக் குறைபாடு அல்லது தலசீமியா.',
      highReasonsEn: 'Hereditary spherocytosis, severe dehydration, or cold agglutinin artifact.',
      highReasonsTa: 'ஸ்பீரோசைடோசிஸ் அல்லது நீர்ச்சத்துக் குறைபாடு.',
    },
  },
  {
    match: /^(?:rdw[-\s]*sd)\b/i,
    meta: {
      canonicalName: 'RDW-SD',
      category: 'Red Cell Indices',
      explanationEn: 'Direct statistical width (in fL) of red blood cell size variation across the population.',
      explanationTa: 'சிவப்பணுக்களின் அளவு மாறுபாட்டின் அகலத்தை (fL) நேரடியாக அளவிடுகிறது.',
      significanceEn: 'Early indicator of mixed red cell sizes (anisocytosis) in evolving deficiencies.',
      significanceTa: 'ஊட்டச்சத்துக் குறைபாட்டின் ஆரம்ப நிலையிலேயே சிவப்பணு அளவு வேறுபாட்டைக் காட்டும்.',
      lowReasonsEn: 'Uniform red blood cell population; lower values are clinically unremarkable.',
      lowReasonsTa: 'சீரான சிவப்பணு அளவு; குறைந்த மதிப்பு கவலைக்குரியதல்ல.',
      highReasonsEn: 'Iron, B12, or folate deficiency, recent transfusion, or reticulocytosis.',
      highReasonsTa: 'இரும்பு, பி12 அல்லது ஃபோலேட் குறைபாடு.',
    },
  },
  {
    match: /^(?:rdw|rdw[-\s]*cv|red\s*cell\s*dist)/i,
    meta: {
      canonicalName: 'RDW-CV',
      category: 'Red Cell Indices',
      explanationEn: 'Percentage coefficient of variation in red blood cell size.',
      explanationTa: 'சிவப்பணுக்களின் அளவு மாறுபாட்டுச் சதவீதத்தைக் கணக்கிடுகிறது.',
      significanceEn: 'Helps distinguish simple iron deficiency (high RDW) from thalassemia trait (normal RDW).',
      significanceTa: 'இரும்புச்சத்துக் குறைபாட்டை தலசீமியாவிலிருந்து வேறுபடுத்த உதவுகிறது.',
      lowReasonsEn: 'Uniformly sized red cells; low RDW is not clinically adverse.',
      lowReasonsTa: 'ஒரே சீரான சிவப்பணு அளவு; மருத்துவ சிக்கலற்றது.',
      highReasonsEn: 'Early iron deficiency, combined nutritional deficiencies, or liver disease.',
      highReasonsTa: 'இரும்பு, பி12 அல்லது ஃபோலேட் குறைபாடு.',
    },
  },
  {
    match: /^(?:platelet\s*count|platelets|\bplt\b|thrombocyte)/i,
    meta: {
      canonicalName: 'Platelet Count',
      category: 'Platelet Indices',
      explanationEn: 'Measures circulating platelets essential for blood clot formation and vessel repair.',
      explanationTa: 'இரத்தம் உறைதலுக்கும் காயம் ஆறுதலுக்கும் உதவும் தட்டணு எண்ணிக்கையை அளவிடுகிறது.',
      significanceEn: 'Critical screen for bleeding risk (low) or reactive clotting states (high).',
      significanceTa: 'இரத்தப்போக்கு அபாயம் அல்லது அதிக உறைதல் தன்மையை மதிப்பிடுகிறது.',
      lowReasonsEn: 'Viral fever (e.g., dengue), immune thrombocytopenia, nutritional deficit, or medication effect.',
      lowReasonsTa: 'வைரஸ் காய்ச்சல், நோய் எதிர்ப்பு தட்டணு குறைவு அல்லது மருந்து தாக்கம்.',
      highReasonsEn: 'Reactive inflammation, iron deficiency, infection recovery, or post-splenectomy state.',
      highReasonsTa: 'இரும்புச்சத்துக் குறைபாடு, தொற்று மீட்சி அல்லது உடல் வீக்கம்.',
    },
  },
  {
    match: /^(?:mpv|mean\s*platelet\s*volume)/i,
    meta: {
      canonicalName: 'MPV',
      category: 'Platelet Indices',
      explanationEn: 'Indicates the average size of circulating platelets produced by the bone marrow.',
      explanationTa: 'எலும்பு மஜ்ஜையால் உருவாக்கப்படும் தட்டணுக்களின் சராசரி அளவைக் காட்டுகிறது.',
      significanceEn: 'Helps assess platelet turnover rate when interpreted alongside Platelet Count.',
      significanceTa: 'தட்டணு உற்பத்தி வேகத்தை தட்டணு எண்ணிக்கையுடன் சேர்த்து மதிப்பிட உதவுகிறது.',
      lowReasonsEn: 'Older circulating platelets or marrow underproduction.',
      lowReasonsTa: 'எலும்பு மஜ்ஜை உற்பத்திக் குறைவு.',
      highReasonsEn: 'Rapid platelet turnover, reactive thrombopoiesis, metabolic stress, or recovery.',
      highReasonsTa: 'விரைவான தட்டணு புதுப்பிப்பு அல்லது தொற்று மீட்சி.',
    },
  },
  {
    match: /^(?:pdw|platelet\s*dist)/i,
    meta: {
      canonicalName: 'PDW',
      category: 'Platelet Indices',
      explanationEn: 'Reflects variability in platelet size across circulating platelets.',
      explanationTa: 'தட்டணுக்களின் அளவு வேறுபாட்டை (மாறுபாட்டை) அளவிடுகிறது.',
      significanceEn: 'Complements MPV in distinguishing reactive platelet changes from marrow shifts.',
      significanceTa: 'தட்டணுக்களின் செயல்பாட்டு மாற்றங்களை மதிப்பிட உதவுகிறது.',
      lowReasonsEn: 'Uniform platelet size distribution; generally benign.',
      lowReasonsTa: 'சீரான தட்டணு அளவு; சாதாரணமானது.',
      highReasonsEn: 'Active platelet activation, inflammation, or varied platelet release from marrow.',
      highReasonsTa: 'தட்டணு செயல்பாடு அதிகரிப்பு அல்லது உடல் அழற்சி.',
    },
  },
  {
    match: /^(?:p[-\s]*lcr|platelet\s*large\s*cell)/i,
    meta: {
      canonicalName: 'P-LCR',
      category: 'Platelet Indices',
      explanationEn: 'Percentage of large platelets (>12 fL) circulating in peripheral blood.',
      explanationTa: 'இரத்தத்தில் உள்ள பெரிய அளவிலான தட்டணுக்களின் (>12 fL) சதவீதத்தைக் குறிக்கிறது.',
      significanceEn: 'Indicates release of young, metabolically active platelets from bone marrow.',
      significanceTa: 'புதிய மற்றும் சுறுசுறுப்பான தட்டணுக்கள் வெளியீட்டைக் காட்டுகிறது.',
      lowReasonsEn: 'Predominance of smaller mature platelets; rarely clinically significant alone.',
      lowReasonsTa: 'சிறிய முதிர்ந்த தட்டணுக்கள் அதிகம் இருப்பது; தனியாக சிக்கலற்றது.',
      highReasonsEn: 'Peripheral platelet destruction with compensatory marrow release or vascular stress.',
      highReasonsTa: 'அதிக தட்டணு புதுப்பிப்பு அல்லது இதய/இரத்த நாள அழுத்தம்.',
    },
  },
  {
    match: /^(?:pct\b|plateletcrit)/i,
    meta: {
      canonicalName: 'PCT (Plateletcrit)',
      category: 'Platelet Indices',
      explanationEn: 'Total percentage of blood volume occupied by platelets.',
      explanationTa: 'மொத்த இரத்த அளவில் தட்டணுக்கள் நிரப்பியுள்ள சதவீதத்தைக் குறிக்கிறது.',
      significanceEn: 'Summarizes overall platelet mass combining platelet count and MPV.',
      significanceTa: 'தட்டணு எண்ணிக்கை மற்றும் அளவின் மொத்த நிறையைச் சுருக்கமாகக் காட்டுகிறது.',
      lowReasonsEn: 'Low platelet count or small platelet volume.',
      lowReasonsTa: 'குறைந்த தட்டணு எண்ணிக்கை அல்லது சிறிய தட்டணு அளவு.',
      highReasonsEn: 'Elevated platelet count, inflammation, or iron deficiency.',
      highReasonsTa: 'அதிக தட்டணு எண்ணிக்கை, வீக்கம் அல்லது இரும்புச்சத்துக் குறைபாடு.',
    },
  },
  {
    match: /\b(?:esr|erythrocyte\s*sed)/i,
    meta: {
      canonicalName: 'ESR',
      category: 'Inflammatory Markers',
      explanationEn: 'Measures how fast red cells settle in one hour as an indirect inflammation marker.',
      explanationTa: 'ஒரு மணி நேரத்தில் சிவப்பணுக்கள் படியும் வேகத்தை அளவிடும் வீக்கக் குறியீடு.',
      significanceEn: 'Non-specific screen for systemic infection, autoimmune flare, or anemia.',
      significanceTa: 'உடல் தொற்று, அழற்சி அல்லது இரத்த சோகையைக் கண்டறிய உதவும் பொதுக் குறியீடு.',
      lowReasonsEn: 'Polycythemia or rigid red cell morphology; low values are rarely abnormal.',
      lowReasonsTa: 'அதிக சிவப்பணு அடர்த்தி; பொதுவாக கவலைக்குரியதல்ல.',
      highReasonsEn: 'Acute or chronic infection, autoimmune inflammation, tissue injury, or anemia.',
      highReasonsTa: 'தொற்று, மூட்டு அழற்சி அல்லது இரத்த சோகை.',
    },
  },
];

function lookupClinicalMeta(testName: string): ClinicalMeta | null {
  const clean = testName.trim();
  for (const entry of CLINICAL_DICTIONARY) {
    if (entry.match.test(clean)) {
      return entry.meta;
    }
  }
  return null;
}

function normalizeStatusLabel(
  rawStatus: string | undefined
): AnalyzedTestOutput['status'] {
  const s = (rawStatus || '').trim().toLowerCase();
  if (s === 'low' || s === 'below normal' || s === 'l' || s === 'low / below normal') {
    return 'Below Normal';
  }
  if (
    s === 'normal' ||
    s === 'within normal range' ||
    s === 'within reference range' ||
    s === 'n'
  ) {
    return 'Within Normal Range';
  }
  if (s === 'high' || s === 'above normal' || s === 'h' || s === 'elevated') {
    return 'Above Normal';
  }
  return 'Indeterminate';
}

function classifyByReferenceRange(
  observedValue: number | null,
  refLow: number | null,
  refHigh: number | null,
  fallbackStatus: AnalyzedTestOutput['status']
): { status: AnalyzedTestOutput['status']; severity: AnalyzedTestOutput['severity'] } {
  if (observedValue === null || !Number.isFinite(observedValue)) {
    const sev =
      fallbackStatus === 'Below Normal' || fallbackStatus === 'Above Normal'
        ? 'warning'
        : 'normal';
    return { status: fallbackStatus, severity: sev };
  }

  if (refLow !== null && Number.isFinite(refLow) && observedValue < refLow) {
    const isCritical = refLow > 0 && observedValue < refLow * 0.72;
    return { status: 'Below Normal', severity: isCritical ? 'critical' : 'warning' };
  }

  if (refHigh !== null && Number.isFinite(refHigh) && observedValue > refHigh) {
    const isCritical = refHigh > 0 && observedValue > refHigh * 1.45;
    return { status: 'Above Normal', severity: isCritical ? 'critical' : 'warning' };
  }

  if (
    (refLow !== null && Number.isFinite(refLow)) ||
    (refHigh !== null && Number.isFinite(refHigh))
  ) {
    return { status: 'Within Normal Range', severity: 'normal' };
  }

  const sev =
    fallbackStatus === 'Below Normal' || fallbackStatus === 'Above Normal'
      ? 'warning'
      : 'normal';
  return { status: fallbackStatus, severity: sev };
}

function parseNumericToken(text: string): number | null {
  const cleaned = text.replace(/[,<>≤≥\s]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseReferenceRangeText(text: string): {
  refLow: number | null;
  refHigh: number | null;
  refRangeText: string;
} {
  const cleaned = text.replace(/^[(\s]+|[)\s]+$/g, '').trim();
  if (!cleaned) return { refLow: null, refHigh: null, refRangeText: '' };

  // Ignore ISO or DD-MM-YYYY dates
  if (/^\d{1,4}[-/]\d{1,2}[-/]\d{2,4}$/.test(cleaned)) {
    return { refLow: null, refHigh: null, refRangeText: '' };
  }

  const rangeMatch = cleaned.match(
    /^(\d[\d,]*(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d[\d,]*(?:\.\d+)?)$/i
  );
  if (rangeMatch) {
    const low = parseNumericToken(rangeMatch[1]);
    const high = parseNumericToken(rangeMatch[2]);
    if (low !== null && high !== null && low <= high) {
      return {
        refLow: low,
        refHigh: high,
        refRangeText: `${rangeMatch[1]} - ${rangeMatch[2]}`,
      };
    }
  }

  const upperMatch = cleaned.match(/^(?:<|<=|≤|up\s*to|upto)\s*(\d[\d,]*(?:\.\d+)?)$/i);
  if (upperMatch) {
    const high = parseNumericToken(upperMatch[1]);
    if (high !== null) {
      return { refLow: null, refHigh: high, refRangeText: cleaned };
    }
  }

  const lowerMatch = cleaned.match(/^(?:>|>=|≥|above)\s*(\d[\d,]*(?:\.\d+)?)$/i);
  if (lowerMatch) {
    const low = parseNumericToken(lowerMatch[1]);
    if (low !== null) {
      return { refLow: low, refHigh: null, refRangeText: cleaned };
    }
  }

  return { refLow: null, refHigh: null, refRangeText: '' };
}

function testMatchKey(name: string, unit: string): string {
  const lower = name.toLowerCase();
  const isAbsolute = /\babs(?:olute)?\b|\banc\b|\balc\b|\baec\b|\bamc\b|\babc\b/.test(lower);
  const isPct = unit.trim() === '%' || /%/.test(lower);

  const stripped = lower
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (/^(?:hb|hemoglobin|haemoglobin)\b/.test(stripped)) return 'hemoglobin';
  if (/(?:total wbc|wbc count|tlc|total leuk|total leuc|white blood)/.test(stripped)) return 'wbc';
  if (/neutrophil|polymorph/.test(stripped)) {
    return isAbsolute ? 'abs_neutrophils' : isPct ? 'neutrophils_pct' : 'neutrophils';
  }
  if (/lymphocyte/.test(stripped)) {
    return isAbsolute ? 'abs_lymphocytes' : isPct ? 'lymphocytes_pct' : 'lymphocytes';
  }
  if (/eosinophil/.test(stripped)) {
    return isAbsolute ? 'abs_eosinophils' : isPct ? 'eosinophils_pct' : 'eosinophils';
  }
  if (/monocyte/.test(stripped)) {
    return isAbsolute ? 'abs_monocytes' : isPct ? 'monocytes_pct' : 'monocytes';
  }
  if (/basophil/.test(stripped)) {
    return isAbsolute ? 'abs_basophils' : isPct ? 'basophils_pct' : 'basophils';
  }
  if (/^(?:anc)$/.test(stripped)) return 'abs_neutrophils';
  if (/^(?:alc)$/.test(stripped)) return 'abs_lymphocytes';
  if (/^(?:aec)$/.test(stripped)) return 'abs_eosinophils';
  if (/^(?:rbc|red blood cell|erythrocyte)/.test(stripped)) return 'rbc';
  if (/^(?:hct|pcv|hematocrit|haematocrit|packed cell)/.test(stripped)) return 'hct';
  if (/^(?:mcv|mean corpuscular volume)/.test(stripped)) return 'mcv';
  if (/^(?:mch|mean corpuscular hemoglobin|mean corpuscular haemoglobin)$/.test(stripped)) return 'mch';
  if (/^(?:mchc|mean corpuscular hemoglobin concentration)/.test(stripped)) return 'mchc';
  if (/^(?:rdw sd)/.test(stripped)) return 'rdwsd';
  if (/^(?:rdw|rdw cv|red cell distribution width)/.test(stripped)) return 'rdwcv';
  if (/^(?:platelet count|platelets|plt|thrombocyte)/.test(stripped)) return 'platelet';
  if (/^(?:mpv|mean platelet volume)/.test(stripped)) return 'mpv';
  if (/^(?:pdw|platelet distribution width)/.test(stripped)) return 'pdw';
  if (/^(?:p lcr|plcr|platelet large cell ratio)/.test(stripped)) return 'plcr';
  if (/^(?:pct|plateletcrit)/.test(stripped)) return 'pct';

  return stripped.replace(/\b(?:count|total|level|serum|blood|plasma|test)\b/g, '').replace(/\s+/g, '');
}

const SKIP_LINE_RE =
  /^(?:patient|name|age|sex|gender|ref(?:erred)?\s*by|doctor|dr\.|date|sample|collected|reported|received|lab\s*(?:id|no|ref)|bill|uhid|mrn|id\b|page\s+\d|end\s+of|printed|note:|disclaimer|interpretation|method:|instrument:|test\s*name|investigation|parameter|biological\s*ref|reference\s*range|units?|status|phone|mobile|email|address|www\.|http)/i;

const KNOWN_MEDICAL_UNIT_RE =
  /^(?:g\/dl|gm\/dl|g%|%|cells\/cu\.?mm|cells\/cumm|\/cu\.?mm|\/cumm|10\^[369]\/u?l|x?10\^[369]\/l|mill(?:ion)?\/cu\.?mm|lakhs?\/cu\.?mm|k\/ul|m\/ul|fl|pg|mg\/dl|u\/l|iu\/l|miu\/l|uiu\/ml|ng\/ml|pg\/ml|mmol\/l|meq\/l|umol\/l|mm\/hr|sec|seconds|ratio)$/i;

function buildTestOutputFromParsed(params: {
  testName: string;
  observedValue: number | null;
  observedValueText: string;
  unit: string;
  refLow: number | null;
  refHigh: number | null;
  refRangeText: string;
  rawStatusHint?: string;
}): AnalyzedTestOutput {
  const cleanName = params.testName.replace(/[:\-–|]+$/, '').trim();
  const meta = lookupClinicalMeta(cleanName);
  const { status, severity } = classifyByReferenceRange(
    params.observedValue,
    params.refLow,
    params.refHigh,
    normalizeStatusLabel(params.rawStatusHint)
  );

  const canonicalName = meta?.canonicalName || cleanName;
  const category = meta?.category || 'Laboratory Panel';
  const explanationEn =
    meta?.explanationEn ||
    `${canonicalName} measured ${params.observedValueText}${params.unit ? ` ${params.unit}` : ''}, classified as ${status}${params.refRangeText ? ` against reference interval ${params.refRangeText}` : ''}.`;
  const explanationTa =
    meta?.explanationTa ||
    `${canonicalName} அளவு ${params.observedValueText}${params.unit ? ` ${params.unit}` : ''} எனப் பதிவாகியுள்ளது (${status}).`;
  const significanceEn =
    meta?.significanceEn ||
    `Evaluates ${canonicalName} status within your laboratory panel for clinical correlation.`;
  const significanceTa =
    meta?.significanceTa ||
    `${canonicalName} மதிப்பு உங்கள் ஆய்வக அறிக்கையின் மருத்துவ மதிப்பீட்டிற்குப் பயன்படுகிறது.`;

  let possibleReasonsEn = '';
  let possibleReasonsTa = '';
  if (status === 'Below Normal') {
    possibleReasonsEn =
      meta?.lowReasonsEn ||
      `Values below reference interval may reflect nutritional deficit, physiological variation, or medication effect requiring physician review.`;
    possibleReasonsTa =
      meta?.lowReasonsTa ||
      `குறைந்த மதிப்புகள் ஊட்டச்சத்துக் குறைபாடு, உடல் நிலை மாற்றம் அல்லது மருந்துகளின் தாக்கத்தால் இருக்கலாம்.`;
  } else if (status === 'Above Normal') {
    possibleReasonsEn =
      meta?.highReasonsEn ||
      `Values above reference interval may reflect inflammation, metabolic load, dehydration, or transient physiological elevation.`;
    possibleReasonsTa =
      meta?.highReasonsTa ||
      `அதிக மதிப்புகள் உடல் வீக்கம், நீர்ச்சத்துக் குறைபாடு அல்லது வளர்சிதை மாற்றத்தால் இருக்கலாம்.`;
  }

  return {
    testName: cleanName,
    canonicalName,
    category,
    observedValue: params.observedValue,
    observedValueText: params.observedValueText,
    unit: params.unit,
    refLow: params.refLow,
    refHigh: params.refHigh,
    refRangeText: params.refRangeText,
    status,
    severity,
    explanationEn,
    explanationTa,
    possibleReasonsEn,
    possibleReasonsTa,
    significanceEn,
    significanceTa,
  };
}

function parseSingleLabLine(line: string): AnalyzedTestOutput | null {
  const trimmed = line.replace(/^[\s*\-•]+/, '').trim();
  if (!trimmed || trimmed.length < 4 || SKIP_LINE_RE.test(trimmed)) {
    return null;
  }

  // Case A: Pipe-separated table row ("Test | Value | Unit | Range | Status")
  if (trimmed.includes('|')) {
    const cells = trimmed
      .split('|')
      .map((c) => c.trim())
      .filter((c, idx, arr) => !(idx === 0 && c === '') && !(idx === arr.length - 1 && c === ''));
    if (cells.length >= 2) {
      const testName = cells[0];
      if (!testName || SKIP_LINE_RE.test(testName) || !/[a-zA-Z]{2,}/.test(testName)) {
        return null;
      }
      const valMatch = cells[1].match(/^([<>≤≥]?\s*\d[\d,]*(?:\.\d+)?)\s*(.*)$/);
      if (valMatch) {
        const observedValueText = valMatch[1].trim();
        const observedValue = parseNumericToken(observedValueText);
        let unit = (cells[2] && !/^(?:low|high|normal|l|h)$/i.test(cells[2]) ? cells[2] : '') || valMatch[2].trim();
        let rangeMeta = { refLow: null as number | null, refHigh: null as number | null, refRangeText: '' };
        let statusHint = '';

        for (let i = 2; i < cells.length; i++) {
          const cell = cells[i];
          const parsedRange = parseReferenceRangeText(cell);
          if (parsedRange.refRangeText && !rangeMeta.refRangeText) {
            rangeMeta = parsedRange;
          } else if (/^(?:low|high|normal|below normal|within normal range|above normal|l|h)$/i.test(cell)) {
            statusHint = cell;
          } else if (i === 2 && !unit && !/\d/.test(cell)) {
            unit = cell;
          }
        }

        return buildTestOutputFromParsed({
          testName,
          observedValue,
          observedValueText,
          unit: unit.replace(/\b(?:low|high|normal|L|H)\b/gi, '').trim(),
          refLow: rangeMeta.refLow,
          refHigh: rangeMeta.refHigh,
          refRangeText: rangeMeta.refRangeText,
          rawStatusHint: statusHint,
        });
      }
    }
  }

  // Case B: Standard space/colon/tab-separated laboratory line
  // Strip trailing status tag (e.g. "Low", "High", "Normal", "(L)", "(H)")
  let work = trimmed;
  let statusHint = '';
  const trailingStatus = work.match(/\s+\(?((?:below|within|above)\s+normal(?:\s+range)?|low|high|normal|L|H)\)?\s*$/i);
  if (trailingStatus) {
    statusHint = trailingStatus[1];
    work = work.slice(0, trailingStatus.index).trim();
  }

  // Detect reference range at the right end of the line:
  // Supports "12.0 - 15.0", "1,50,000 - 4,10,000", "(80 - 100)", "< 200", "> 40", "Up to 40"
  let refLow: number | null = null;
  let refHigh: number | null = null;
  let refRangeText = '';
  let trailingRangeUnit = '';

  const rangeSuffixRe =
    /(?:\s+|\t|\()((?:\d[\d,]*(?:\.\d+)?\s*(?:-|–|—|to)\s*\d[\d,]*(?:\.\d+)?)|(?:(?:<=|>=|<|>|≤|≥|up\s*to|upto)\s*\d[\d,]*(?:\.\d+)?))(?:\s+([a-zA-Z%µ][a-zA-Z0-9%µ\/^.\s]{0,16}?))?\)?\s*$/i;
  const rangeMatch = work.match(rangeSuffixRe);

  if (rangeMatch && rangeMatch.index !== undefined) {
    const candidate = parseReferenceRangeText(rangeMatch[1]);
    if (candidate.refRangeText) {
      refLow = candidate.refLow;
      refHigh = candidate.refHigh;
      refRangeText = candidate.refRangeText;
      trailingRangeUnit = (rangeMatch[2] || '').trim();
      work = work.slice(0, rangeMatch.index).trim();
    }
  }

  // Also capture trailing status flag if it sat between value/unit and range
  const innerStatus = work.match(/\s+\(?(low|high|normal|L|H)\)?\s*$/i);
  if (innerStatus && !statusHint) {
    statusHint = innerStatus[1];
    work = work.slice(0, innerStatus.index).trim();
  }

  // Now `work` should be "<Test Name>[:\s]+<Observed Value> [<Flag>] [<Unit>]"
  // Match standalone observed number preceded by whitespace, ':', '=', or tab (so B12, HbA1c, T3, T4, 25-OH are NOT matched)
  const valMatch = work.match(
    /^([A-Za-z][A-Za-z0-9\s(),./+\-&_']{1,68}?)(?:\s*[:=]\s*|\s+)([<>≤≥]?\s*\d[\d,]*(?:\.\d+)?)(?:\s+(.*))?$/
  );
  if (!valMatch) {
    return null;
  }

  const rawName = valMatch[1].replace(/[:=\-–\s]+$/, '').trim();
  const observedValueText = valMatch[2].trim();
  const observedValue = parseNumericToken(observedValueText);
  let rest = (valMatch[3] || '').trim();

  if (!rawName || SKIP_LINE_RE.test(rawName) || observedValue === null) {
    return null;
  }

  // Extract inline flag from `rest` (e.g. "L g/dL" or "High %")
  const inlineFlag = rest.match(/^\(?(low|high|normal|L|H)\)?(?:\s+(.*))?$/i);
  if (inlineFlag) {
    if (!statusHint) statusHint = inlineFlag[1];
    rest = (inlineFlag[2] || '').trim();
  }

  const trailingUnitFlag = rest.match(/^(.*?)\s+\(?(low|high|normal|L|H)\)?$/i);
  if (trailingUnitFlag) {
    if (!statusHint) statusHint = trailingUnitFlag[2];
    rest = trailingUnitFlag[1].trim();
  }

  // Clean unit (fall back to unit after range if printed at far right)
  const unit = rest.replace(/^[(\s]+|[)\s]+$/g, '').trim() || trailingRangeUnit;

  // Safety filter: if no reference range was present, require either a known biomarker OR a known medical unit
  if (!refRangeText && !lookupClinicalMeta(rawName) && !KNOWN_MEDICAL_UNIT_RE.test(unit)) {
    return null;
  }

  return buildTestOutputFromParsed({
    testName: rawName,
    observedValue,
    observedValueText,
    unit,
    refLow,
    refHigh,
    refRangeText,
    rawStatusHint: statusHint,
  });
}

export function parseTestsFromRawText(rawText: string): AnalyzedTestOutput[] {
  if (!rawText || !rawText.trim()) return [];
  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const results: AnalyzedTestOutput[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < rawLines.length; i++) {
    let parsed = parseSingleLabLine(rawLines[i]);

    // Support two-line OCR format where test name is on line i and numeric value+unit+range is on line i+1
    if (
      !parsed &&
      i + 1 < rawLines.length &&
      /[a-zA-Z]{2,}/.test(rawLines[i]) &&
      !SKIP_LINE_RE.test(rawLines[i]) &&
      !/\d/.test(rawLines[i].replace(/\b(?:B12|HbA1c|T3|T4|D3|25-OH|CA-?125)\b/gi, '')) &&
      /^[<>≤≥]?\s*\d/.test(rawLines[i + 1])
    ) {
      const combined = `${rawLines[i]} ${rawLines[i + 1]}`;
      parsed = parseSingleLabLine(combined);
      if (parsed) i++; // consume line i+1
    }

    if (parsed) {
      const key = testMatchKey(parsed.testName, parsed.unit) || parsed.testName.toLowerCase();
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        results.push(parsed);
      }
    }
  }

  return results;
}

function enforceSingleAnemiaTypeFromMcv(report: AnalyzedReportOutput): void {
  const mcvTest = report.tests.find((t) =>
    /\bmcv\b|mean\s*corpuscular\s*volume/i.test(`${t.testName} ${t.canonicalName}`)
  );
  if (!mcvTest || mcvTest.observedValue === null || !Number.isFinite(mcvTest.observedValue)) {
    return;
  }

  const mcv = mcvTest.observedValue;
  const anemiaTypeEn =
    mcv < 80 ? 'Microcytic' : mcv <= 100 ? 'Normocytic' : 'Macrocytic';
  const anemiaTypeTa =
    mcv < 80
      ? 'மைக்ரோசைடிக் (சிறிய இரத்த அணு)'
      : mcv <= 100
        ? 'நார்மோசைடிக் (சாதாரண அளவு இரத்த அணு)'
        : 'மேக்ரோசைடிக் (பெரிய இரத்த அணு)';

  const normalizeTextEn = (txt: string): string => {
    if (!txt) return txt;
    // Collapse any multi-type list like "microcytic, normocytic, or macrocytic"
    let out = txt.replace(
      /\b(?:microcytic|normocytic|macrocytic)(?:(?:\s*(?:,|\/|\bor\b|\band\b|\bto\b|-)\s*)+\b(?:microcytic|normocytic|macrocytic)\b)+/gi,
      anemiaTypeEn
    );
    // Replace any single conflicting anemia morphology word
    out = out.replace(/\b(?:microcytic|normocytic|macrocytic)\b/gi, anemiaTypeEn);
    return out;
  };

  const normalizeTextTa = (txt: string): string => {
    if (!txt) return txt;
    return txt.replace(
      /(?:மைக்ரோசைடிக்|நார்மோசைடிக்|மேக்ரோசைடிக்)(?:(?:\s*(?:,|\/|அல்லது|மற்றும்|-)\s*)+(?:மைக்ரோசைடிக்|நார்மோசைடிக்|மேக்ரோசைடிக்))*/gi,
      anemiaTypeTa
    );
  };

  report.summaryEn = normalizeTextEn(report.summaryEn);
  report.summaryTa = normalizeTextTa(report.summaryTa);

  const hbTest = report.tests.find((t) =>
    /^(?:hb|hemoglobin|haemoglobin)\b/i.test(`${t.testName} ${t.canonicalName}`)
  );
  const hasLowHb = hbTest?.status === 'Below Normal';
  const mentionsAnemia = /\banemia\b|\banaemia\b/i.test(report.summaryEn) || hasLowHb;

  if (mentionsAnemia && !new RegExp(`\\b${anemiaTypeEn}\\b`, 'i').test(report.summaryEn)) {
    report.summaryEn = `${report.summaryEn.trim()} Anemia classification (MCV ${mcv} fL): ${anemiaTypeEn} anemia.`.trim();
  }
  if (mentionsAnemia && !report.summaryTa.includes(anemiaTypeTa)) {
    report.summaryTa = `${report.summaryTa.trim()} MCV (${mcv} fL) அடிப்படையிலான இரத்த சோகை வகை: ${anemiaTypeTa} இரத்த சோகை.`.trim();
  }

  report.alerts = (report.alerts || []).map((a) => ({
    ...a,
    titleEn: normalizeTextEn(a.titleEn),
    reasonEn: normalizeTextEn(a.reasonEn),
    actionEn: normalizeTextEn(a.actionEn),
    titleTa: normalizeTextTa(a.titleTa),
    reasonTa: normalizeTextTa(a.reasonTa),
    actionTa: normalizeTextTa(a.actionTa),
  }));

  report.tests = report.tests.map((t) => ({
    ...t,
    explanationEn: normalizeTextEn(t.explanationEn),
    significanceEn: normalizeTextEn(t.significanceEn),
    possibleReasonsEn: normalizeTextEn(t.possibleReasonsEn),
    explanationTa: normalizeTextTa(t.explanationTa),
    significanceTa: normalizeTextTa(t.significanceTa),
    possibleReasonsTa: normalizeTextTa(t.possibleReasonsTa),
  }));
}

export function reconcileReportWithRawText(
  report: AnalyzedReportOutput
): AnalyzedReportOutput {
  const normalizedGeminiTests: AnalyzedTestOutput[] = (report.tests || []).map((t) => {
    const meta = lookupClinicalMeta(t.testName || t.canonicalName);
    const { status, severity } = classifyByReferenceRange(
      typeof t.observedValue === 'number' && Number.isFinite(t.observedValue)
        ? t.observedValue
        : parseNumericToken(t.observedValueText || ''),
      typeof t.refLow === 'number' && Number.isFinite(t.refLow) ? t.refLow : null,
      typeof t.refHigh === 'number' && Number.isFinite(t.refHigh) ? t.refHigh : null,
      normalizeStatusLabel(t.status)
    );

    // If Gemini omitted numeric refLow/refHigh, try parsing them from refRangeText
    let refLow = typeof t.refLow === 'number' && Number.isFinite(t.refLow) ? t.refLow : null;
    let refHigh = typeof t.refHigh === 'number' && Number.isFinite(t.refHigh) ? t.refHigh : null;
    let refRangeText = t.refRangeText || '';
    if (refLow === null && refHigh === null && refRangeText) {
      const parsedRange = parseReferenceRangeText(refRangeText);
      refLow = parsedRange.refLow;
      refHigh = parsedRange.refHigh;
      if (parsedRange.refRangeText) refRangeText = parsedRange.refRangeText;
    }

    const obsVal =
      typeof t.observedValue === 'number' && Number.isFinite(t.observedValue)
        ? t.observedValue
        : parseNumericToken(t.observedValueText || '');
    const classified = classifyByReferenceRange(obsVal, refLow, refHigh, status);

    return {
      ...t,
      canonicalName: t.canonicalName || meta?.canonicalName || t.testName,
      category: t.category || meta?.category || 'Laboratory Panel',
      observedValue: obsVal,
      refLow,
      refHigh,
      refRangeText,
      status: classified.status,
      severity:
        t.severity === 'critical' || classified.severity === 'critical'
          ? 'critical'
          : classified.status === 'Within Normal Range'
            ? 'normal'
            : classified.severity,
    };
  });

  // Parse EVERY test from rawText deterministically and merge any tests Gemini missed
  const rawParsedTests = parseTestsFromRawText(report.rawText || '');
  const mergedTests: AnalyzedTestOutput[] = [...normalizedGeminiTests];
  const existingKeys = new Set(
    normalizedGeminiTests.map(
      (t) => testMatchKey(t.testName, t.unit) || testMatchKey(t.canonicalName, t.unit)
    )
  );

  for (const parsed of rawParsedTests) {
    const key =
      testMatchKey(parsed.testName, parsed.unit) ||
      testMatchKey(parsed.canonicalName, parsed.unit);
    if (key && !existingKeys.has(key)) {
      existingKeys.add(key);
      mergedTests.push(parsed);
    }
  }

  // Ensure alerts reflect any newly recovered abnormal/critical biomarkers
  const existingAlertKeys = new Set(
    (report.alerts || []).map((a) => testMatchKey(a.testName, ''))
  );
  const alerts = [...(report.alerts || [])];
  for (const t of mergedTests) {
    const aKey = testMatchKey(t.testName, '');
    if (t.severity === 'critical' && !existingAlertKeys.has(aKey)) {
      existingAlertKeys.add(aKey);
      alerts.push({
        testName: t.testName,
        severity: 'critical',
        titleEn: `${t.testName} Markedly ${t.status === 'Below Normal' ? 'Low' : 'High'}`,
        titleTa: `${t.testName} குறிப்பிடத்தக்க மாறுபாடு`,
        reasonEn: `Observed ${t.observedValueText} ${t.unit} is outside reference range (${t.refRangeText || 'clinical reference'}).`,
        reasonTa: `பரிசோதனை மதிப்பு ${t.observedValueText} ${t.unit} வரம்பிற்கு வெளியே உள்ளது.`,
        actionEn: 'Review promptly with your physician for clinical correlation.',
        actionTa: 'உடனடியாக மருத்துவரிடம் ஆலோசிக்கவும்.',
      });
    }
  }

  const out: AnalyzedReportOutput = {
    ...report,
    alerts,
    tests: mergedTests,
  };

  enforceSingleAnemiaTypeFromMcv(out);
  return out;
}

export async function analyzeMedicalReport(params: {
  fileBuffer: Buffer;
  mimeType: string;
  fileName: string;
  profile: HealthProfile | null;
}): Promise<AnalyzedReportOutput> {
  const ai = getGeminiClient();
  const base64Data = params.fileBuffer.toString('base64');

  const profileContext = params.profile
    ? `Patient Clinical Profile: Age=${params.profile.age ?? 'unspecified'}, Gender=${params.profile.gender || 'unspecified'}, Known Conditions=${params.profile.conditions || 'none documented'}, Active Medications=${params.profile.medications || 'none documented'}, Medical/Family History=${params.profile.medicalHistory || 'none documented'}, Allergies=${params.profile.allergies || 'none documented'}.`
    : 'Patient Clinical Profile: Not provided.';

  const systemInstruction = `You are a senior clinical laboratory pathologist and medical report interpreter for MediLens AI, a production clinical intelligence platform.
MANDATORY EXHAUSTIVE EXTRACTION RULES:
1. OCR & Document Extraction: Transcribe EVERY laboratory test line verbatim in rawText, preserving exact test names, numeric values, units, and printed reference intervals in order.
2. NEVER STOP EARLY / ZERO TEST LIMIT: Parse EVERY SINGLE laboratory test row from the report into the tests array one by one as separate rows. NEVER stop after 3 tests, NEVER sample only top rows, NEVER group differential counts or indices together, and NEVER skip Lymphocytes, Eosinophils, Monocytes, Basophils, Absolute counts, RBC, HCT/PCV, MCV, MCH, MCHC, RDW-CV, RDW-SD, Platelet Count, MPV, PDW, P-LCR, or PCT. If the report contains 26 tests, return all 26 entries in tests[]. If it contains 10, return all 10.
3. Readability Safeguard: Only set isReadable=false and ocrQuality='unreadable' if the file is blank, corrupted, illegible, or not a medical document.
4. Exact Reference Range Status: Prioritize printed laboratory reference intervals on the report. Set observedValue, unit, refLow, refHigh, refRangeText accurately. Classify status strictly as "Below Normal" (when below refLow), "Within Normal Range" (within range), or "Above Normal" (above refHigh), and severity as "normal", "warning", or "critical".
5. ANEMIA MCV CLASSIFICATION RULE: If anemia or low Hemoglobin is discussed, determine ONLY ONE anemia type strictly from MCV: "Microcytic" if MCV < 80, "Normocytic" if MCV 80–100, "Macrocytic" if MCV > 100. NEVER state multiple conflicting types together.
6. Concise Bilingual Output (English & Tamil): Keep per-test explanationEn, explanationTa, significanceEn, significanceTa to 1 short sentence (10–14 words max) so ALL rows fit cleanly and fast; set possibleReasonsEn/Ta to "" for "Within Normal Range" rows. Provide 2–3 summary sentences (summaryEn/summaryTa), 3–4 doctorQuestionsEn/Ta, and 3–5 glossary terms.`;

  const response = await generateWithModelFallback(ai, {
    model: 'gemini-3.1-flash-lite',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: base64Data,
          },
        },
        {
          text: `Perform complete OCR transcription and extract EVERY SINGLE test row (every parameter, never stopping at 3) from "${params.fileName}". ${profileContext} Return complete structured JSON with all tests, alerts, bilingual interpretations, and single MCV-based anemia classification if applicable.`,
        },
      ],
    },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isReadable: { type: Type.BOOLEAN },
          ocrQuality: { type: Type.STRING, description: 'One of: high, partial, unreadable' },
          readabilityMessage: { type: Type.STRING },
          reportTitle: { type: Type.STRING },
          labName: { type: Type.STRING },
          reportDate: { type: Type.STRING, description: 'ISO YYYY-MM-DD date if visible, else today date' },
          rawText: { type: Type.STRING },
          tests: {
            type: Type.ARRAY,
            description: 'Complete list of EVERY laboratory parameter row extracted from the report without any row limit',
            items: {
              type: Type.OBJECT,
              properties: {
                testName: { type: Type.STRING },
                canonicalName: { type: Type.STRING },
                category: { type: Type.STRING },
                observedValue: { type: Type.NUMBER, nullable: true },
                observedValueText: { type: Type.STRING },
                unit: { type: Type.STRING },
                refLow: { type: Type.NUMBER, nullable: true },
                refHigh: { type: Type.NUMBER, nullable: true },
                refRangeText: { type: Type.STRING },
                status: {
                  type: Type.STRING,
                  description: 'Below Normal | Within Normal Range | Above Normal | Indeterminate',
                },
                severity: { type: Type.STRING, description: 'normal | warning | critical' },
                explanationEn: { type: Type.STRING },
                explanationTa: { type: Type.STRING },
                possibleReasonsEn: { type: Type.STRING },
                possibleReasonsTa: { type: Type.STRING },
                significanceEn: { type: Type.STRING },
                significanceTa: { type: Type.STRING },
              },
              required: [
                'testName',
                'canonicalName',
                'category',
                'observedValueText',
                'unit',
                'refRangeText',
                'status',
                'severity',
                'explanationEn',
                'explanationTa',
                'possibleReasonsEn',
                'possibleReasonsTa',
                'significanceEn',
                'significanceTa',
              ],
            },
          },
          summaryEn: { type: Type.STRING },
          summaryTa: { type: Type.STRING },
          glossary: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                definitionEn: { type: Type.STRING },
                definitionTa: { type: Type.STRING },
              },
              required: ['term', 'definitionEn', 'definitionTa'],
            },
          },
          doctorQuestionsEn: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          doctorQuestionsTa: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          alerts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                testName: { type: Type.STRING },
                severity: { type: Type.STRING, description: 'warning or critical' },
                titleEn: { type: Type.STRING },
                titleTa: { type: Type.STRING },
                reasonEn: { type: Type.STRING },
                reasonTa: { type: Type.STRING },
                actionEn: { type: Type.STRING },
                actionTa: { type: Type.STRING },
              },
              required: ['testName', 'severity', 'titleEn', 'titleTa', 'reasonEn', 'reasonTa', 'actionEn', 'actionTa'],
            },
          },
        },
        required: [
          'isReadable',
          'ocrQuality',
          'readabilityMessage',
          'reportTitle',
          'labName',
          'reportDate',
          'rawText',
          'tests',
          'summaryEn',
          'summaryTa',
          'glossary',
          'doctorQuestionsEn',
          'doctorQuestionsTa',
          'alerts',
        ],
      },
    },
  });

  const parsed = parseCleanJson<AnalyzedReportOutput>(response.text, '{}');
  return reconcileReportWithRawText(parsed);
}

export interface SmartRecommendationOutput {
  testName: string;
  priority: 'High Priority' | 'Moderate Priority' | 'Routine Discussion';
  rationaleEn: string;
  rationaleTa: string;
  discussionPointsEn: string;
  discussionPointsTa: string;
}

export async function generateNextTestRecommendations(params: {
  profile: HealthProfile | null;
  recentReports: Array<{
    title: string;
    reportDate: string;
    tests: Array<{
      testName: string;
      observedValueText: string;
      unit: string;
      status: string;
      refRangeText: string;
    }>;
  }>;
  symptoms: string;
}): Promise<SmartRecommendationOutput[]> {
  const ai = getGeminiClient();

  const systemInstruction = `You are a senior clinical decision-support analyst for MediLens AI.
Evaluate the patient's longitudinal laboratory history, clinical profile, and reported symptoms to recommend focused follow-up diagnostic evaluations to review with a licensed physician.
RULES:
- Provide rigorous clinical rationale linking specific abnormal/borderline lab values, trends, medications, or symptoms to each suggested follow-up test.
- Frame each recommendation clearly as a clinical discussion point for physician review rather than a binding prescription or confirmed diagnosis.
- Assign priority levels: "High Priority", "Moderate Priority", or "Routine Discussion".
- Provide clear, professional English (En) and natural Tamil (Ta) text for both rationale and physician discussion points.`;

  const prompt = JSON.stringify({
    profile: params.profile,
    recentReports: params.recentReports,
    currentSymptoms: params.symptoms || 'None reported',
  });

  const response = await generateWithModelFallback(ai, {
    model: 'gemini-3.1-flash-lite',
    contents: `Based on this patient clinical profile, lab history, and current symptoms, provide 3 to 5 prioritized follow-up diagnostic test recommendations to discuss with a physician:\n${prompt}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            testName: { type: Type.STRING },
            priority: {
              type: Type.STRING,
              description: 'High Priority | Moderate Priority | Routine Discussion',
            },
            rationaleEn: { type: Type.STRING },
            rationaleTa: { type: Type.STRING },
            discussionPointsEn: { type: Type.STRING },
            discussionPointsTa: { type: Type.STRING },
          },
          required: [
            'testName',
            'priority',
            'rationaleEn',
            'rationaleTa',
            'discussionPointsEn',
            'discussionPointsTa',
          ],
        },
      },
    },
  });

  return parseCleanJson<SmartRecommendationOutput[]>(response.text, '[]');
}
