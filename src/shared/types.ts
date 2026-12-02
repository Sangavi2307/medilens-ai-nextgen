export type Language = 'en' | 'ta';

export type GenderOption = 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say';

export type TestStatus =
  | 'Below Normal'
  | 'Within Normal Range'
  | 'Above Normal'
  | 'Indeterminate';

export type TestSeverity = 'normal' | 'warning' | 'critical';

export type RecommendationPriority =
  | 'High Priority'
  | 'Moderate Priority'
  | 'Routine Discussion';

export interface UserAccount {
  id: string;
  email: string;
  isGuest: boolean;
  createdAt: string;
}

export interface HealthProfile {
  userId: string;
  fullName: string;
  age: number | null;
  gender: GenderOption | '';
  heightCm: number | null;
  weightKg: number | null;
  medicalHistory: string;
  conditions: string;
  medications: string;
  allergies: string;
  preferredLanguage: Language;
  updatedAt: string;
}

export interface GlossaryItem {
  term: string;
  definitionEn: string;
  definitionTa: string;
}

export interface HealthAlert {
  testName: string;
  severity: 'warning' | 'critical';
  titleEn: string;
  titleTa: string;
  reasonEn: string;
  reasonTa: string;
  actionEn: string;
  actionTa: string;
}

export interface LabTestResult {
  id: string;
  reportId: string;
  testName: string;
  canonicalName: string;
  category: string;
  observedValue: number | null;
  observedValueText: string;
  unit: string;
  refLow: number | null;
  refHigh: number | null;
  refRangeText: string;
  status: TestStatus;
  severity: TestSeverity;
  explanationEn: string;
  explanationTa: string;
  possibleReasonsEn: string;
  possibleReasonsTa: string;
  significanceEn: string;
  significanceTa: string;
}

export interface MedicalReport {
  id: string;
  userId: string;
  title: string;
  labName: string;
  reportDate: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  rawText: string;
  ocrQuality: 'high' | 'partial' | 'unreadable';
  isReadable: boolean;
  readabilityMessage: string;
  summaryEn: string;
  summaryTa: string;
  glossary: GlossaryItem[];
  doctorQuestionsEn: string[];
  doctorQuestionsTa: string[];
  alerts: HealthAlert[];
  tests: LabTestResult[];
  createdAt: string;
}

export interface SmartRecommendation {
  id: string;
  userId: string;
  reportId: string | null;
  testName: string;
  priority: RecommendationPriority;
  rationaleEn: string;
  rationaleTa: string;
  discussionPointsEn: string;
  discussionPointsTa: string;
  symptomsContext: string;
  saved: boolean;
  createdAt: string;
}
