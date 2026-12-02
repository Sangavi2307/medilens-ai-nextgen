import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { api } from '../lib/api';
import { getT } from '../lib/i18n';
import type { GenderOption, HealthProfile, Language } from '../shared/types';

interface HealthProfileViewProps {
  profile: HealthProfile | null;
  lang: Language;
  onSaved: (profile: HealthProfile) => void;
}

export function HealthProfileView({ profile, lang, onSaved }: HealthProfileViewProps) {
  const t = getT(lang);

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [age, setAge] = useState(profile?.age !== null && profile?.age !== undefined ? String(profile.age) : '');
  const [gender, setGender] = useState<GenderOption | ''>(profile?.gender || '');
  const [heightCm, setHeightCm] = useState(
    profile?.heightCm !== null && profile?.heightCm !== undefined ? String(profile.heightCm) : ''
  );
  const [weightKg, setWeightKg] = useState(
    profile?.weightKg !== null && profile?.weightKg !== undefined ? String(profile.weightKg) : ''
  );
  const [medicalHistory, setMedicalHistory] = useState(profile?.medicalHistory || '');
  const [conditions, setConditions] = useState(profile?.conditions || '');
  const [medications, setMedications] = useState(profile?.medications || '');
  const [allergies, setAllergies] = useState(profile?.allergies || '');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(
    profile?.preferredLanguage || lang
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || '');
    setAge(profile.age !== null ? String(profile.age) : '');
    setGender(profile.gender || '');
    setHeightCm(profile.heightCm !== null ? String(profile.heightCm) : '');
    setWeightKg(profile.weightKg !== null ? String(profile.weightKg) : '');
    setMedicalHistory(profile.medicalHistory || '');
    setConditions(profile.conditions || '');
    setMedications(profile.medications || '');
    setAllergies(profile.allergies || '');
    setPreferredLanguage(profile.preferredLanguage || 'en');
  }, [profile]);

  const parsedHeight = Number(heightCm);
  const parsedWeight = Number(weightKg);
  const bmi =
    parsedHeight >= 30 && parsedWeight >= 2
      ? (parsedWeight / Math.pow(parsedHeight / 100, 2)).toFixed(1)
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    if (age !== '' && (Number(age) < 0 || Number(age) > 125)) {
      setError('Age must be between 0 and 125 years.');
      return;
    }
    if (heightCm !== '' && (Number(heightCm) < 30 || Number(heightCm) > 260)) {
      setError('Height must be between 30 and 260 cm.');
      return;
    }
    if (weightKg !== '' && (Number(weightKg) < 2 || Number(weightKg) > 400)) {
      setError('Weight must be between 2 and 400 kg.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateProfile({
        fullName,
        age: age === '' ? null : Number(age),
        gender,
        heightCm: heightCm === '' ? null : Number(heightCm),
        weightKg: weightKg === '' ? null : Number(weightKg),
        medicalHistory,
        conditions,
        medications,
        allergies,
        preferredLanguage,
      });
      onSaved(res.profile);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save health profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#102A43]">{t.profile.title}</h1>
        <p className="mt-1 text-sm text-[#718096]">{t.profile.subtitle}</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DDF5E2] p-4 text-sm font-medium text-[#102A43]">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          <span>{t.profile.savedSuccess}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#DCE7F2] bg-white p-6 shadow-xs space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.fullName}</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Aravind Subramanian"
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.age}</label>
            <input
              type="number"
              min={0}
              max={125}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="e.g., 42"
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.gender}</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as GenderOption | '')}
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            >
              <option value="">Select</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.heightCm}</label>
            <input
              type="number"
              step="0.1"
              min={30}
              max={260}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="e.g., 170"
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.weightKg}</label>
            <input
              type="number"
              step="0.1"
              min={2}
              max={400}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="e.g., 68"
              className="font-mono-tabular mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.preferredLanguage}</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value === 'ta' ? 'ta' : 'en')}
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            >
              <option value="en">English</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </select>
          </div>
        </div>

        {bmi && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#DCE7F2] bg-[#F3F8FC] px-4 py-3">
            <span className="text-xs font-semibold text-[#183247]">{t.profile.bmiLabel}</span>
            <span className="font-mono-tabular text-base font-bold text-[#102A43]">
              {bmi} kg/m²
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.conditions}</label>
            <textarea
              rows={3}
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="e.g., Type 2 Diabetes, Hypothyroidism, Mild Hypertension"
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.medications}</label>
            <textarea
              rows={3}
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="e.g., Metformin 500mg, Levothyroxine 50mcg, Vitamin D3"
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.allergies}</label>
            <textarea
              rows={3}
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g., Penicillin, Sulfa drugs, Peanuts, None known"
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183247]">{t.profile.medicalHistory}</label>
            <textarea
              rows={3}
              value={medicalHistory}
              onChange={(e) => setMedicalHistory(e.target.value)}
              placeholder="e.g., Past surgeries, family history of heart disease or diabetes"
              className="mt-1.5 w-full rounded-lg border border-[#DCE7F2] bg-white px-3.5 py-2.5 text-sm text-[#183247] focus:border-[#102A43] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#102A43] px-6 py-3 text-sm font-semibold text-white hover:bg-[#163B59] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? '...' : t.profile.saveBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
