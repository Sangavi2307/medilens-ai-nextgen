import { GoogleGenAI, Type } from '@google/genai';
import type { HealthProfile } from '../shared/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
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
    ? `Patient Context: Age=${params.profile.age ?? 'unknown'}, Gender=${params.profile.gender || 'unspecified'}, Conditions=${params.profile.conditions || 'none listed'}, Medications=${params.profile.medications || 'none listed'}, Medical History=${params.profile.medicalHistory || 'none listed'}.`
    : 'Patient Context: Not provided.';

  const systemInstruction = `You are a careful clinical laboratory report parser and patient-education explainer for MediLens AI.
Follow these strict medical safety and accuracy rules:
1. Extract text accurately from the uploaded PDF or medical report image. Preserve the original report wording in rawText.
2. If the document is blank, severely blurred, corrupted, or not a medical/laboratory report, set isReadable=false, ocrQuality='unreadable', explain clearly in readabilityMessage, do NOT invent test results, and do NOT give false reassurance.
3. For every valid medical test found, extract testName (as printed), a standardized canonicalName (e.g. "Hemoglobin", "Fasting Blood Glucose", "HbA1c", "LDL Cholesterol", "HDL Cholesterol", "Triglycerides", "TSH", "Creatinine", "ALT (SGPT)", "AST (SGOT)", "Vitamin D", "Platelet Count", "WBC Count"), category (e.g. "Complete Blood Count", "Lipid Profile", "Glycemic Control", "Thyroid Panel", "Liver Function", "Kidney Function", "Vitamins & Minerals"), observedValue (numeric value or null), observedValueText, unit, refLow, refHigh, and refRangeText.
4. Use reference ranges printed on the uploaded report whenever available. Only consider age/sex standard ranges when report ranges are missing, and clearly mention that in refRangeText or explanation.
5. Classify each test accurately into "Below Normal", "Within Normal Range", "Above Normal", or "Indeterminate". Assign severity: "normal", "warning" (mild/moderate outside range), or "critical" (markedly abnormal values requiring prompt physician evaluation, e.g., severe hypoglycemia/hyperglycemia, critical potassium, markedly low hemoglobin, very high troponin/creatinine/bilirubin).
6. Never diagnose diseases or prescribe medicines. Always communicate uncertainty (e.g., "may be associated with", "possible factors include"). Never present possible causes as confirmed diagnoses.
7. Provide clear, simple, accurate explanations in BOTH English (En) and natural, respectful Tamil (Ta).
8. Generate practical questions the patient can discuss with their healthcare professional in both English and Tamil.`;

  const response = await ai.models.generateContent({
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
          text: `Analyze this uploaded medical report file ("${params.fileName}"). ${profileContext} Extract all laboratory text, parse every test row, classify against reference ranges, detect risk alerts, and provide simple bilingual English and Tamil explanations.`,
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

  const text = (response.text ?? '{}').trim();
  const parsed = JSON.parse(text) as AnalyzedReportOutput;
  return parsed;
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

  const systemInstruction = `You are a clinical decision-support educator for MediLens AI.
Generate thoughtful, personalized follow-up test discussion points based on the user's health profile, previous lab reports, and reported symptoms.
CRITICAL RULES:
- Every suggestion MUST be framed explicitly as a discussion point to review with a qualified healthcare professional, NOT as a mandatory instruction, diagnosis, or prescription.
- Clearly explain why each follow-up test might be considered by a clinician.
- Assign priority levels: "High Priority", "Moderate Priority", or "Routine Discussion".
- Provide clear English (En) and natural Tamil (Ta) text for both rationale and discussion points.`;

  const prompt = JSON.stringify({
    profile: params.profile,
    recentReports: params.recentReports,
    currentSymptoms: params.symptoms || 'None reported',
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Based on this patient history, lab trends, and symptoms, suggest 3 to 5 follow-up test discussion points to bring to a qualified doctor:\n${prompt}`,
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

  const text = (response.text ?? '[]').trim();
  return JSON.parse(text) as SmartRecommendationOutput[];
}
