import { jsPDF } from 'jspdf';
import type { HealthProfile, Language, MedicalReport } from '../shared/types';

export function exportClinicalReportPdf(params: {
  report: MedicalReport;
  profile: HealthProfile | null;
  allReports: MedicalReport[];
  lang: Language;
}) {
  const { report, profile, allReports } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxLineWidth = pageWidth - margin * 2;
  let y = 46;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 46;
    }
  };

  const addWrappedText = (text: string, fontSize: number, color: [number, number, number], lineHeight = 14) => {
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text || '-', maxLineWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  // Header Banner
  doc.setFillColor(16, 42, 67);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('MediLens AI — Clinical Report Summary', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(168, 230, 176);
  doc.text(
    `Generated ${new Date().toISOString().slice(0, 10)}  |  Educational Summary for Physician Review`,
    margin,
    54
  );

  y = 96;

  // 1. Patient Profile Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(16, 42, 67);
  doc.text('1. Patient Profile Details', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  const bmi =
    profile?.heightCm && profile?.weightKg
      ? (profile.weightKg / Math.pow(profile.heightCm / 100, 2)).toFixed(1)
      : 'N/A';
  addWrappedText(
    `Name: ${profile?.fullName || 'Not specified'}   |   Age: ${profile?.age ?? 'N/A'}   |   Gender: ${profile?.gender || 'N/A'}   |   BMI: ${bmi}`,
    10,
    [24, 50, 71]
  );
  addWrappedText(
    `Conditions: ${profile?.conditions || 'None listed'}   |   Medications: ${profile?.medications || 'None listed'}   |   Allergies: ${profile?.allergies || 'None listed'}`,
    10,
    [71, 85, 105]
  );
  y += 10;

  // 2. Uploaded Report Details
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(16, 42, 67);
  doc.text('2. Uploaded Report Details', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  addWrappedText(
    `Title: ${report.title}   |   Lab: ${report.labName}   |   Report Date: ${report.reportDate}   |   File: ${report.fileName}`,
    10,
    [24, 50, 71]
  );
  addWrappedText(
    `Extraction Quality: ${report.ocrQuality.toUpperCase()} (${report.readabilityMessage || 'Verified'})`,
    10,
    [71, 85, 105]
  );
  y += 10;

  // 3. Health Alerts
  if (report.alerts.length > 0) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text('3. Priority Health Alerts', margin, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    for (const alert of report.alerts) {
      addWrappedText(
        `[${alert.severity.toUpperCase()}] ${alert.testName}: ${alert.titleEn} — ${alert.reasonEn} Action: ${alert.actionEn}`,
        9.5,
        [127, 29, 29],
        13
      );
      y += 4;
    }
    y += 8;
  }

  // 4. Extracted Medical Test Values & Classifications
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(16, 42, 67);
  doc.text('4. Extracted Biomarkers & Reference Classifications', margin, y);
  y += 16;

  for (const test of report.tests) {
    ensureSpace(58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(16, 42, 67);
    doc.text(
      `${test.testName}: ${test.observedValueText} ${test.unit}  (Ref: ${test.refRangeText || 'N/A'})  [${test.status}]`,
      margin,
      y
    );
    y += 13;

    doc.setFont('helvetica', 'normal');
    addWrappedText(test.explanationEn, 9, [71, 85, 105], 12);
    if (test.status !== 'Within Normal Range' && test.possibleReasonsEn) {
      addWrappedText(`Possible non-diagnostic factors: ${test.possibleReasonsEn}`, 9, [113, 128, 150], 12);
    }
    y += 6;
  }

  // 5. AI Report Summary & Doctor Questions
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(16, 42, 67);
  doc.text('5. AI Clinical Summary & Questions for Your Doctor', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  addWrappedText(report.summaryEn, 10, [24, 50, 71], 14);
  y += 6;

  if (report.doctorQuestionsEn.length > 0) {
    report.doctorQuestionsEn.forEach((q, idx) => {
      addWrappedText(`${idx + 1}. ${q}`, 9.5, [22, 59, 89], 13);
    });
  }
  y += 10;

  // 6. Health Trend Comparison (if prior reports exist)
  const previous = allReports.find((r) => r.id !== report.id);
  if (previous) {
    ensureSpace(60);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(16, 42, 67);
    doc.text(`6. Longitudinal Comparison vs ${previous.reportDate} (${previous.title})`, margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal');

    let compared = 0;
    for (const curr of report.tests) {
      const prevMatch = previous.tests.find(
        (p) => p.canonicalName.toLowerCase() === curr.canonicalName.toLowerCase()
      );
      if (prevMatch && curr.observedValue !== null && prevMatch.observedValue !== null) {
        const diff = (curr.observedValue - prevMatch.observedValue).toFixed(2);
        addWrappedText(
          `${curr.canonicalName}: ${prevMatch.observedValueText} ${prevMatch.unit} -> ${curr.observedValueText} ${curr.unit} (Change: ${Number(diff) >= 0 ? '+' : ''}${diff})`,
          9.5,
          [24, 50, 71],
          13
        );
        compared++;
      }
    }
    if (compared === 0) {
      addWrappedText('No matching numeric biomarkers between selected and previous report.', 9.5, [113, 128, 150], 13);
    }
    y += 10;
  }

  // 7. Healthcare Disclaimer
  ensureSpace(64);
  doc.setDrawColor(200, 214, 229);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(16, 42, 67);
  doc.text('Healthcare & Educational Disclaimer', margin, y);
  y += 13;
  doc.setFont('helvetica', 'normal');
  addWrappedText(
    'MediLens AI provides educational explanations of laboratory values and does not diagnose diseases, prescribe medications, or replace evaluation by a licensed healthcare professional. Seek immediate medical care for severe symptoms or urgent laboratory findings.',
    8.5,
    [113, 128, 150],
    11
  );

  const safeSlug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'medilens-report';
  doc.save(`${safeSlug}-${report.reportDate}.pdf`);
}
