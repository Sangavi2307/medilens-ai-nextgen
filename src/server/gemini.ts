import { GoogleGenAI, Type } from '@google/genai';
import type { HealthProfile } from '../shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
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

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  try {
    return await ai.models.generateContent(params);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const isModelNotFound =
      msg.includes('404') || msg.includes('NOT_FOUND') || msg.toLowerCase().includes('is not found');
    if (isModelNotFound && params.model === 'gemini-4-hydrogen') {
      return await ai.models.generateContent({
        ...params,
        model: 'gemini-2.5-flash',
      });
    }
    throw err;
  }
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
Deliver authoritative, structured, medically accurate, and patient-accessible clinical interpretations while adhering to clinical safety:
1. OCR & Document Extraction: Transcribe all legible laboratory text verbatim in rawText, preserving test names, numeric values, flags, units, laboratory headers, and printed reference intervals.
2. Readability Safeguard: If the file is blank, corrupted, illegible, or not a medical/laboratory document, set isReadable=false, ocrQuality='unreadable', explain why in readabilityMessage, and do NOT fabricate values.
3. Structured Biomarker Parsing: Extract every reported parameter with exact testName, standardized canonicalName (e.g., "Hemoglobin", "Fasting Blood Glucose", "HbA1c", "LDL Cholesterol", "HDL Cholesterol", "Triglycerides", "TSH", "Creatinine", "ALT (SGPT)", "AST (SGOT)", "Vitamin D", "Platelet Count", "WBC Count"), organ/panel category, numeric observedValue (or null), observedValueText, unit, refLow, refHigh, and refRangeText.
4. Reference Interval Classification: Prioritize reference ranges printed on the uploaded laboratory report. When a printed range is absent, apply standard adult age/sex clinical intervals and note that explicitly. Classify status strictly as "Below Normal", "Within Normal Range", "Above Normal", or "Indeterminate", and severity as "normal", "warning", or "critical".
5. Professional Clinical Interpretation (English & Tamil):
   - summaryEn & summaryTa: Write a cohesive, physician-grade clinical overview synthesizing key findings across organ systems (e.g., glycemic, lipid, hematologic, renal, hepatic, thyroid), highlighting correlations across related markers, and relating observations to the patient's clinical profile.
   - explanationEn & explanationTa: For each test, explain clearly what the biomarker evaluates physiologically, how far the observed result sits from the reference interval, and its clinical meaning in clear, dignified language.
   - significanceEn & significanceTa: Explain the clinical and preventive health significance of the result (including normal results) and practical monitoring considerations.
   - possibleReasonsEn & possibleReasonsTa: For abnormal or borderline results, outline well-established clinical differential considerations, pre-analytical factors (hydration, fasting state, medication effects), and physiological causes without issuing a definitive diagnosis or prescribing drugs.
6. Risk Prioritization & Consultation Guide: Flag critical or markedly abnormal values in alerts with concrete clinical rationale and timely evaluation guidance. Provide 4–6 targeted, high-value questions for the patient's physician in doctorQuestionsEn and doctorQuestionsTa.`;

  const response = await generateWithModelFallback(ai, {
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: base64Data,
          },
        },
        {
          text: `Perform complete OCR extraction and professional clinical analysis on the uploaded medical report ("${params.fileName}"). ${profileContext} Return structured JSON with full raw text, parsed biomarkers, clinical alerts, terminology definitions, and comprehensive bilingual (English and Tamil) clinical interpretations.`,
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
          tests: {
            type: Type.ARRAY,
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
        },
        required: [
          'isReadable',
          'ocrQuality',
          'readabilityMessage',
          'reportTitle',
          'labName',
          'reportDate',
          'rawText',
          'summaryEn',
          'summaryTa',
          'glossary',
          'doctorQuestionsEn',
          'doctorQuestionsTa',
          'alerts',
          'tests',
        ],
      },
    },
  });

  return parseCleanJson<AnalyzedReportOutput>(response.text, '{}');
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
    model: 'gemini-4-hydrogen',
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
