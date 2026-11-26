import { jsPDF } from 'jspdf';
import type { RecoveryWorkspaceData } from '../types/rehab';

export function exportRecoveryPassportPdf(workspace: RecoveryWorkspaceData): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  const checkPage = (needed = 40) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 48;
    }
  };

  const addHeading = (title: string) => {
    checkPage(44);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(13, 148, 136);
    doc.text(title, 44, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.line(44, y, pageWidth - 44, y);
    y += 16;
  };

  const addLine = (text: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(text, pageWidth - 88) as string[];
    for (const line of wrapped) {
      checkPage(16);
      doc.text(line, 44, y);
      y += 14;
    }
  };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('REHABMATE — DIGITAL RECOVERY PASSPORT', 44, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(153, 246, 228);
  doc.text(`Generated ${new Date().toLocaleString()} · Patient-Controlled Longitudinal Summary`, 44, 58);
  y = 110;

  const p = workspace.patientProfile;
  if (p?.isDemo) {
    doc.setFillColor(240, 253, 250);
    doc.rect(44, y - 12, pageWidth - 88, 24, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 118, 110);
    doc.text('FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.', 52, y + 3);
    y += 26;
  }

  addHeading('1. Patient Profile & Clinical Context');
  if (p) {
    addLine(`Name: ${p.fullName}   |   Patient ID: ${p.patientCode}   |   Age: ${p.age}`, true);
    addLine(`Assigned Clinician: ${p.assignedDoctorName}`);
    addLine(`Conditions: ${p.medicalConditions || 'Not specified'}`);
    addLine(`Limitations: ${p.medicalLimitations || 'Not specified'}`);
    addLine(`Allergies: ${p.allergies || 'None reported'}   |   Preferred Language: ${p.preferredLanguage === 'ta' ? 'Tamil' : 'English'}`);
  }
  y += 10;

  addHeading('2. Uploaded Medical Documents & Clinician Approvals');
  if (workspace.medicalDocuments.length === 0) {
    addLine('No documents uploaded yet.');
  } else {
    for (const d of workspace.medicalDocuments) {
      addLine(`• ${d.title} (${d.category}, ${d.documentDate}) — Status: ${d.status.toUpperCase()}`, true);
    }
  }
  for (const a of workspace.doctorApprovals) {
    addLine(`Verification by ${a.doctorName} on ${new Date(a.approvedAt).toLocaleDateString()}: ${a.decision.toUpperCase()} — ${a.approvedInstructions}`);
  }
  y += 10;

  addHeading('3. Doctor-Approved Exercise Plans');
  if (workspace.exercisePlans.length === 0) {
    addLine('No doctor-approved exercise plans active.');
  } else {
    for (const plan of workspace.exercisePlans) {
      addLine(`• ${plan.title} — ${plan.targetReps} reps · ${plan.frequency} (Verified by ${plan.verifiedByDoctorName})`, true);
      addLine(`  Precautions: ${plan.precautions}`);
    }
  }
  y += 10;

  addHeading('4. Tracked Camera Exercise Sessions');
  if (workspace.exerciseSessions.length === 0) {
    addLine('No camera exercise sessions logged yet.');
  } else {
    for (const s of workspace.exerciseSessions.slice(0, 12)) {
      addLine(
        `• ${new Date(s.createdAt).toLocaleDateString()} — ${s.exerciseName}: ${s.completedReps}/${s.targetReps} reps (${s.durationSeconds}s, ${s.handSide} hand) [${s.status}]`
      );
    }
  }
  y += 10;

  addHeading('5. Medications & Confirmations');
  const approvedMeds = workspace.medicineSchedules.filter(
    (m) => m.verified && m.approvalStatus !== 'pending_doctor' && m.approvalStatus !== 'rejected'
  );
  if (approvedMeds.length === 0) {
    addLine('No doctor-approved medicine schedules recorded.');
  } else {
    for (const m of approvedMeds) {
      addLine(`• ${m.medicineName} — ${m.dosage}, ${m.timing} (${m.frequency})`, true);
    }
    for (const c of workspace.medicineConfirmations.slice(0, 10)) {
      addLine(`  ${c.reminderDate} (${c.scheduledTime}): ${c.medicineName} — ${c.status.toUpperCase()}`);
    }
  }
  y += 10;

  addHeading('6. Pain & Symptom Reports');
  if (workspace.painReports.length === 0) {
    addLine('No pain reports recorded.');
  } else {
    for (const r of workspace.painReports.slice(0, 10)) {
      addLine(
        `• ${new Date(r.createdAt).toLocaleDateString()} — Pain ${r.painLevel}/10 (${r.location}, ${r.timingContext.replace('_', ' ')})${r.safetyAlertTriggered ? ' [SAFETY ALERT]' : ''}`
      );
      if (r.comments) addLine(`  Notes: ${r.comments}`);
    }
  }
  y += 10;

  addHeading('7. Follow-Up Appointments');
  if (workspace.appointments.length === 0) {
    addLine('No appointments scheduled.');
  } else {
    for (const a of workspace.appointments) {
      addLine(`• ${a.scheduledDate} ${a.scheduledTime} — ${a.title} with ${a.doctorName} (${a.status})`);
    }
  }

  doc.save(`REHABMATE_Passport_${p?.patientCode || 'Patient'}.pdf`);
}
