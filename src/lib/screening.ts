import type { HealthProfile } from '../shared/types';

export interface ScreeningGuidanceItem {
  id: string;
  titleEn: string;
  titleTa: string;
  categoryEn: string;
  categoryTa: string;
  intervalEn: string;
  intervalTa: string;
  statusEn: string;
  statusTa: string;
  basisEn: string;
  basisTa: string;
  priority: 'Recommended Window' | 'Risk-Based Discussion' | 'Routine Preventive';
}

export function getAgeBasedScreeningGuidance(
  profile: HealthProfile | null
): ScreeningGuidanceItem[] {
  if (!profile || profile.age === null) return [];

  const age = profile.age;
  const gender = profile.gender;
  const history = `${profile.medicalHistory} ${profile.conditions}`.toLowerCase();
  const bmi =
    profile.heightCm && profile.weightKg
      ? profile.weightKg / Math.pow(profile.heightCm / 100, 2)
      : null;

  const items: ScreeningGuidanceItem[] = [];

  if (age >= 18) {
    items.push({
      id: 'bp-screening',
      titleEn: 'Blood Pressure Screening',
      titleTa: 'இரத்த அழுத்த பரிசோதனை',
      categoryEn: 'Cardiovascular Health',
      categoryTa: 'இதய மற்றும் இரத்த நாள ஆரோக்கியம்',
      intervalEn:
        age >= 40 || history.includes('hypertension') || history.includes('bp')
          ? 'Annually (or at every routine visit)'
          : 'Every 3–5 years if previously normal; annually if elevated',
      intervalTa:
        age >= 40 || history.includes('hypertension') || history.includes('bp')
          ? 'ஆண்டுதோறும் (அல்லது மருத்துவ வருகையின் போது)'
          : 'சாதாரணமாக இருந்தால் 3–5 ஆண்டுகளுக்கு ஒருமுறை; அதிகமாக இருந்தால் ஆண்டுதோறும்',
      statusEn: age >= 40 ? 'Routine Annual Check' : 'Baseline Preventive Check',
      statusTa: age >= 40 ? 'வருடாந்திர பரிசோதனை' : 'அடிப்படை தடுப்பு பரிசோதனை',
      basisEn: 'USPSTF adult hypertension screening guidance for adults aged 18+.',
      basisTa: '18 வயதுக்கு மேற்பட்டவர்களுக்கான பொதுவான இரத்த அழுத்த வழிகாட்டுதல்.',
      priority: age >= 40 ? 'Recommended Window' : 'Routine Preventive',
    });
  }

  const diabetesRisk =
    age >= 35 ||
    (bmi !== null && bmi >= 25) ||
    history.includes('diabetes') ||
    history.includes('pcos') ||
    history.includes('sugar');

  if (diabetesRisk) {
    items.push({
      id: 'diabetes-screening',
      titleEn: 'Fasting Blood Glucose & HbA1c Screening',
      titleTa: 'உண்ணாவிரத சர்க்கரை மற்றும் HbA1c பரிசோதனை',
      categoryEn: 'Metabolic & Glycemic Panel',
      categoryTa: 'வளர்சிதை மாற்றம் & சர்க்கரை',
      intervalEn: 'Every 3 years if normal; more frequently if borderline or risk factors present',
      intervalTa: 'சாதாரணமாக இருந்தால் 3 ஆண்டுகளுக்கு ஒருமுறை; அபாயக் காரணிகள் இருந்தால் அடிக்கடி',
      statusEn: 'Eligibility Window Active',
      statusTa: 'தகுதி காலத்திற்குள் உள்ளது',
      basisEn:
        age >= 35
          ? 'Age ≥ 35 years (or elevated BMI / documented metabolic history).'
          : 'Documented BMI ≥ 25 or metabolic risk history in your profile.',
      basisTa: 'வயது 35+ அல்லது சுயவிவரத்தில் உள்ள வளர்சிதை மாற்ற அபாயக் காரணிகள்.',
      priority: 'Recommended Window',
    });
  }

  if (age >= 20) {
    const lipidFrequent =
      age >= 40 ||
      history.includes('cholesterol') ||
      history.includes('heart') ||
      history.includes('cardiac') ||
      history.includes('thyroid');
    items.push({
      id: 'lipid-panel',
      titleEn: 'Lipid Profile (Cholesterol & Triglycerides)',
      titleTa: 'கொழுப்பு அளவு பரிசோதனை (Lipid Profile)',
      categoryEn: 'Cardiovascular Risk',
      categoryTa: 'இதய நோய் அபாய மதிப்பீடு',
      intervalEn: lipidFrequent ? 'Every 1–2 years (discuss with clinician)' : 'Every 4–6 years baseline check',
      intervalTa: lipidFrequent ? '1–2 ஆண்டுகளுக்கு ஒருமுறை' : '4–6 ஆண்டுகளுக்கு ஒருமுறை அடிப்படை பரிசோதனை',
      statusEn: lipidFrequent ? 'Periodic Monitoring Suggested' : 'Baseline Interval',
      statusTa: lipidFrequent ? 'தொடர் கண்காணிப்பு' : 'அடிப்படை இடைவெளி',
      basisEn: 'Cardiovascular preventive guidance considering age and recorded risk profile.',
      basisTa: 'வயது மற்றும் பதிவு செய்யப்பட்ட அபாய காரணிகளின் அடிப்படையில்.',
      priority: lipidFrequent ? 'Recommended Window' : 'Routine Preventive',
    });
  }

  if (gender === 'Female' && age >= 21 && age <= 65) {
    items.push({
      id: 'cervical-screening',
      titleEn: 'Cervical Screening (Pap Test / hrHPV)',
      titleTa: 'கர்ப்பப்பை வாய் பரிசோதனை (Pap / HPV)',
      categoryEn: 'Preventive Oncology',
      categoryTa: 'புற்றுநோய் தடுப்பு பரிசோதனை',
      intervalEn:
        age >= 30
          ? 'Pap every 3 years, hrHPV every 5 years, or co-testing every 5 years'
          : 'Pap cytology every 3 years (ages 21–29)',
      intervalTa:
        age >= 30
          ? 'Pap 3 ஆண்டுகளுக்கு ஒருமுறை அல்லது HPV 5 ஆண்டுகளுக்கு ஒருமுறை'
          : '21–29 வயது: 3 ஆண்டுகளுக்கு ஒருமுறை Pap பரிசோதனை',
      statusEn: 'Age-Matched Preventive Guideline',
      statusTa: 'வயதிற்கேற்ற தடுப்பு வழிகாட்டுதல்',
      basisEn: 'General clinical preventive screening window for adult females aged 21–65.',
      basisTa: '21–65 வயதுடைய பெண்களுக்கான பொதுவான தடுப்பு பரிசோதனை வழிகாட்டி.',
      priority: 'Recommended Window',
    });
  }

  if (gender === 'Female' && age >= 40 && age <= 74) {
    items.push({
      id: 'breast-screening',
      titleEn: 'Breast Cancer Screening (Mammography)',
      titleTa: 'மார்பகப் பரிசோதனை (Mammography)',
      categoryEn: 'Preventive Oncology',
      categoryTa: 'புற்றுநோய் தடுப்பு பரிசோதனை',
      intervalEn: 'Biennial (every 2 years) from age 40–74; earlier/annual if family history',
      intervalTa: '40–74 வயது: 2 ஆண்டுகளுக்கு ஒருமுறை (குடும்ப வரலாறு இருந்தால் மருத்துவருடன் ஆலோசிக்கவும்)',
      statusEn: 'Recommended Window',
      statusTa: 'பரிந்துரைக்கப்பட்ட காலம்',
      basisEn: 'USPSTF biennial mammography screening window starting at age 40.',
      basisTa: '40 வயது முதல் பரிந்துரைக்கப்படும் வழக்கமான தடுப்பு பரிசோதனை.',
      priority: 'Recommended Window',
    });
  }

  if (age >= 45 && age <= 75) {
    items.push({
      id: 'colorectal-screening',
      titleEn: 'Colorectal Cancer Screening (FIT / Stool DNA / Colonoscopy)',
      titleTa: 'பெருங்குடல் பரிசோதனை (FIT / Colonoscopy)',
      categoryEn: 'Preventive Oncology',
      categoryTa: 'புற்றுநோய் தடுப்பு பரிசோதனை',
      intervalEn: 'FIT annually or Colonoscopy every 10 years (if average risk)',
      intervalTa: 'ஆண்டுதோறும் FIT அல்லது 10 ஆண்டுகளுக்கு ஒருமுறை Colonoscopy',
      statusEn: 'Age-Eligible Screening Window',
      statusTa: 'தகுதி காலத்திற்குள் உள்ளது',
      basisEn: 'Recommended starting at age 45 for average-risk adults.',
      basisTa: '45 வயது முதல் பொதுவாகப் பரிந்துரைக்கப்படும் தடுப்பு பரிசோதனை.',
      priority: 'Recommended Window',
    });
  }

  if (gender === 'Male' && age >= 50) {
    items.push({
      id: 'prostate-discussion',
      titleEn: 'Prostate Health Discussion (PSA Testing)',
      titleTa: 'புரோஸ்டேட் ஆரோக்கிய ஆலோசனை (PSA)',
      categoryEn: 'Shared Clinical Decision',
      categoryTa: 'மருத்துவர் ஆலோசனை பிரிவு',
      intervalEn: 'Individualized decision with physician (ages 55–69 or 45+ with family history)',
      intervalTa: 'மருத்துவருடன் தனிப்பட்ட ஆலோசனைக்குப் பிறகு முடிவு செய்யவும்',
      statusEn: 'Discuss with Physician',
      statusTa: 'மருத்துவருடன் ஆலோசிக்கவும்',
      basisEn: 'Shared decision-making guidance based on age and individual risk profile.',
      basisTa: 'வயது மற்றும் தனிப்பட்ட அபாய காரணிகளின் அடிப்படையில்.',
      priority: 'Risk-Based Discussion',
    });
  }

  if (age >= 65 || (gender === 'Female' && age >= 50 && history.includes('fracture'))) {
    items.push({
      id: 'bone-density',
      titleEn: 'Bone Mineral Density (DEXA Scan)',
      titleTa: 'எலும்பு அடர்த்தி பரிசோதனை (DEXA)',
      categoryEn: 'Musculoskeletal Health',
      categoryTa: 'எலும்பு ஆரோக்கியம்',
      intervalEn: 'Baseline scan with repeat interval guided by T-score',
      intervalTa: 'அடிப்படை ஸ்கேன் முடிவுகளுக்கு ஏற்ப மருத்துவர் வழிகாட்டுதல்',
      statusEn: 'Preventive Eligibility Active',
      statusTa: 'பரிசோதனைக்குத் தகுதியான வயது',
      basisEn: 'Osteoporosis preventive screening guidance for older adults and higher-risk profiles.',
      basisTa: 'வயது மற்றும் எலும்பு ஆரோக்கிய அபாய காரணிகளின் அடிப்படையில்.',
      priority: 'Recommended Window',
    });
  }

  if (history.includes('thyroid') || history.includes('fatigue') || age >= 35) {
    items.push({
      id: 'thyroid-vitamin-check',
      titleEn: 'Thyroid Panel (TSH) & Vitamin D / B12 Discussion',
      titleTa: 'தைராய்டு (TSH) மற்றும் வைட்டமின் D / B12 ஆலோசனை',
      categoryEn: 'Endocrine & Nutritional',
      categoryTa: 'நாளமில்லா சுரப்பி & ஊட்டச்சத்து',
      intervalEn: 'As clinically indicated by symptoms, diet, or baseline lab history',
      intervalTa: 'அறிகுறிகள் அல்லது முந்தைய அறிக்கைகளின் அடிப்படையில் மருத்துவ ஆலோசனை',
      statusEn: 'Optional Discussion Point',
      statusTa: 'விருப்ப ஆலோசனைப் புள்ளி',
      basisEn: 'General clinical consideration when symptoms, fatigue, or prior endocrine history exist.',
      basisTa: 'அறிகுறிகள் அல்லது தைராய்டு வரலாறு உள்ளவர்களுக்கு.',
      priority: 'Risk-Based Discussion',
    });
  }

  return items;
}
