import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Appointment,
  AppNotification,
  CaregiverAccess,
  CaregiverProfile,
  DoctorApproval,
  DoctorProfile,
  ExercisePlan,
  ExerciseSession,
  ExerciseVideoRecord,
  ExtractedInstruction,
  FingerExerciseType,
  FoodConfirmation,
  FoodScheduleItem,
  GapLog,
  MedicalDocument,
  MedicineConfirmation,
  MedicineSchedule,
  PainReport,
  PassportShare,
  PatientProfile,
  UserRole,
} from '../src/types/rehab.ts';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  fullName: string;
  emailVerified: boolean;
  verificationToken?: string;
  resetToken?: string;
  avatarUrl?: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface DatabaseState {
  users: StoredUser[];
  patientProfiles: PatientProfile[];
  doctorProfiles: DoctorProfile[];
  caregiverProfiles: CaregiverProfile[];
  medicalDocuments: MedicalDocument[];
  extractedInstructions: ExtractedInstruction[];
  doctorApprovals: DoctorApproval[];
  exercisePlans: ExercisePlan[];
  exerciseSessions: ExerciseSession[];
  medicineSchedules: MedicineSchedule[];
  medicineConfirmations: MedicineConfirmation[];
  foodSchedules: FoodScheduleItem[];
  foodConfirmations: FoodConfirmation[];
  painReports: PainReport[];
  appointments: Appointment[];
  caregiverAccess: CaregiverAccess[];
  notifications: AppNotification[];
  gapLogs: GapLog[];
  passportShares: PassportShare[];
  exerciseVideos?: Partial<Record<FingerExerciseType, ExerciseVideoRecord>>;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'rehabmate-store.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function createDemoSampleDocumentFile(): string {
  ensureDirectories();
  const fileName = 'demo_ananya_kumar_discharge_note.svg';
  const filePath = path.resolve(UPLOADS_DIR, fileName);

  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1060" viewBox="0 0 840 1060">
  <rect width="840" height="1060" fill="#FFFFFF" />
  <rect x="28" y="28" width="784" height="1004" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2" rx="12" />
  <rect x="28" y="28" width="784" height="58" fill="#0F172A" rx="12" />
  <text x="52" y="63" font-family="sans-serif" font-size="14" font-weight="bold" fill="#5EEAD4">FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.</text>

  <text x="52" y="132" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F172A">DEMO REHABILITATION DISCHARGE NOTE</text>
  <text x="52" y="160" font-family="sans-serif" font-size="14" fill="#475569">Department of Hand Physiotherapy · Sample Post-Discharge Guidance</text>
  <line x1="52" y1="180" x2="788" y2="180" stroke="#E2E8F0" stroke-width="1.5" />

  <text x="52" y="216" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0F172A">Patient Name:</text>
  <text x="190" y="216" font-family="sans-serif" font-size="14" fill="#1E293B">Ananya Kumar</text>
  <text x="460" y="216" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0F172A">Patient ID:</text>
  <text x="560" y="216" font-family="sans-serif" font-size="14" fill="#1E293B">RH-DEMO-001</text>

  <text x="52" y="246" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0F172A">Age:</text>
  <text x="190" y="246" font-family="sans-serif" font-size="14" fill="#1E293B">28 Years</text>
  <text x="460" y="246" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0F172A">Document Date:</text>
  <text x="580" y="246" font-family="sans-serif" font-size="14" fill="#1E293B">2026-11-20</text>

  <text x="52" y="294" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0D9488">DOCUMENTED CONDITION</text>
  <text x="52" y="320" font-family="sans-serif" font-size="14" fill="#1E293B">Finger stiffness and reduced finger mobility following immobilization.</text>

  <line x1="52" y1="348" x2="788" y2="348" stroke="#E2E8F0" stroke-width="1.5" />
  <text x="52" y="384" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0D9488">HOME PHYSIOTHERAPY EXERCISE INSTRUCTIONS</text>

  <rect x="52" y="406" width="736" height="72" fill="#FFFFFF" stroke="#CBD5E1" rx="8" />
  <text x="72" y="434" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0F172A">1. Finger Open and Close</text>
  <text x="72" y="458" font-family="sans-serif" font-size="13" fill="#475569">Prescription: 5 repetitions per session · Slow controlled palm open and gentle finger close.</text>

  <rect x="52" y="492" width="736" height="72" fill="#FFFFFF" stroke="#CBD5E1" rx="8" />
  <text x="72" y="520" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0F172A">2. Finger Spreading and Closing</text>
  <text x="72" y="544" font-family="sans-serif" font-size="13" fill="#475569">Prescription: 5 repetitions per session · Spread fingers comfortably wide, then bring together.</text>

  <rect x="52" y="578" width="736" height="72" fill="#FFFFFF" stroke="#CBD5E1" rx="8" />
  <text x="72" y="606" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0F172A">3. Thumb-to-Fingertip Touch</text>
  <text x="72" y="630" font-family="sans-serif" font-size="13" fill="#475569">Prescription: 1 round · Gently touch thumb to index, middle, ring, and little fingertips.</text>

  <text x="52" y="694" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0D9488">MEDICATION PRESCRIPTION</text>
  <text x="52" y="720" font-family="sans-serif" font-size="14" fill="#475569">No medicine prescription included in this sample rehabilitation note.</text>

  <text x="52" y="768" font-family="sans-serif" font-size="15" font-weight="bold" fill="#0D9488">PRECAUTIONS &amp; FOLLOW-UP</text>
  <text x="52" y="796" font-family="sans-serif" font-size="14" fill="#1E293B">- Move strictly within a comfortable, pain-free range. Do not force stiff joints.</text>
  <text x="52" y="822" font-family="sans-serif" font-size="14" fill="#1E293B">- Stop exercises immediately if sharp pain, sudden swelling, or numbness occurs.</text>
  <text x="52" y="848" font-family="sans-serif" font-size="14" fill="#1E293B">- Follow-up physiotherapy review scheduled in 7 days.</text>

  <rect x="52" y="904" width="736" height="86" fill="#F0FDFA" stroke="#99F6E4" rx="8" />
  <text x="72" y="936" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0F766E">DEMO CLINICIAN VERIFICATION RECORD</text>
  <text x="72" y="960" font-family="sans-serif" font-size="13" fill="#115E59">Verified by: Dr. Kavitha Raman (Demo Clinician – Fictional Account)</text>
  <text x="72" y="980" font-family="sans-serif" font-size="11" fill="#475569">FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.</text>
</svg>`;

  fs.writeFileSync(filePath, svgContent, 'utf-8');
  return fileName;
}

function buildSeedState(): DatabaseState {
  const demoFileName = createDemoSampleDocumentFile();
  const now = new Date();
  const isoDay = (daysAgo: number) => {
    const d = new Date(now.getTime() - daysAgo * 86400000);
    return d.toISOString();
  };
  const dateOnly = (daysOffset: number) => {
    const d = new Date(now.getTime() + daysOffset * 86400000);
    return d.toISOString().slice(0, 10);
  };

  const demoPassword = hashPassword('DemoRehab2026!');

  const patientUserId = 'usr_demo_patient_ananya';
  const doctorUserId = 'usr_demo_doctor_kavitha';
  const caregiverUserId = 'usr_demo_caregiver_priya';

  const patientProfileId = 'pat_demo_rh_001';
  const doctorProfileId = 'doc_demo_kavitha';
  const caregiverProfileId = 'cg_demo_priya';

  const demoDocId = 'doc_sample_ananya_001';
  const demoExtractionId = 'ext_sample_ananya_001';

  return {
    users: [
      {
        id: patientUserId,
        email: 'ananya.demo@rehabmate.example',
        passwordHash: demoPassword,
        role: 'patient',
        fullName: 'Ananya Kumar',
        emailVerified: true,
        avatarUrl: '/src/assets/images/avatar_patient_ananya_1795673789461.jpg',
        isDemo: true,
        createdAt: isoDay(10),
      },
      {
        id: doctorUserId,
        email: 'dr.kavitha.demo@rehabmate.example',
        passwordHash: demoPassword,
        role: 'doctor',
        fullName: 'Dr. Kavitha Raman (Demo Clinician)',
        emailVerified: true,
        avatarUrl: '/src/assets/images/avatar_doctor_demo_1795673790052.jpg',
        isDemo: true,
        createdAt: isoDay(15),
      },
      {
        id: caregiverUserId,
        email: 'priya.demo@rehabmate.example',
        passwordHash: demoPassword,
        role: 'caregiver',
        fullName: 'Priya Kumar (Demo Caregiver)',
        emailVerified: true,
        isDemo: true,
        createdAt: isoDay(10),
      },
    ],
    patientProfiles: [
      {
        id: patientProfileId,
        userId: patientUserId,
        patientCode: 'RH-DEMO-001',
        fullName: 'Ananya Kumar',
        age: 28,
        dob: '1998-04-14',
        gender: 'Female',
        phone: '+91 98400 00001 (Demo)',
        email: 'ananya.demo@rehabmate.example',
        address: 'Demo Address, Chennai, Tamil Nadu',
        emergencyContact: 'Priya Kumar (Sister) · +91 98400 00002 (Demo)',
        medicalConditions: 'Finger stiffness and reduced finger mobility (FICTIONAL HACKATHON DEMO DATA).',
        previousSurgeries: 'None recorded in demo profile.',
        allergies: 'None reported in demo profile.',
        currentMedications: 'None prescribed in demo sample.',
        medicalLimitations: 'Avoid forceful flexion or lifting heavy objects with affected hand.',
        rehabHistory: 'Home-guided finger mobility program initiated post-discharge.',
        preferredLanguage: 'en',
        assignedDoctorId: doctorProfileId,
        assignedDoctorName: 'Dr. Kavitha Raman (Demo Clinician – Fictional Account)',
        updatedAt: isoDay(1),
        isDemo: true,
      },
    ],
    doctorProfiles: [
      {
        id: doctorProfileId,
        userId: doctorUserId,
        fullName: 'Dr. Kavitha Raman (Demo Clinician – Fictional Account)',
        specialty: 'Hand & Upper Limb Rehabilitation Physiotherapy',
        clinicName: 'REHABMATE Demo Rehabilitation Clinic (Fictional)',
        licenseLabel: 'FICTIONAL HACKATHON DEMO ACCOUNT',
        bio: 'Fictional demonstration physiotherapist account for verifying extracted home rehabilitation plans.',
        avatarUrl: '/src/assets/images/avatar_doctor_demo_1795673790052.jpg',
        isDemo: true,
      },
    ],
    caregiverProfiles: [
      {
        id: caregiverProfileId,
        userId: caregiverUserId,
        fullName: 'Priya Kumar (Demo Caregiver – Fictional Account)',
        relationship: 'Sister / Home Caregiver',
        phone: '+91 98400 00002 (Demo)',
        email: 'priya.demo@rehabmate.example',
        isDemo: true,
      },
    ],
    medicalDocuments: [
      {
        id: demoDocId,
        patientId: patientProfileId,
        uploadedBy: patientUserId,
        title: 'Post-Discharge Hand Physiotherapy Plan (Sample Demo Record)',
        category: 'Physiotherapy Report',
        documentDate: dateOnly(-5),
        fileName: demoFileName,
        mimeType: 'image/svg+xml',
        fileSize: 3420,
        fileUrl: `/api/documents/${demoDocId}/file`,
        rawTextContent:
          'FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.\nPatient Name: Ananya Kumar | Age: 28 | Patient ID: RH-DEMO-001\nCondition: Finger stiffness and reduced finger mobility.\nExercises:\n1. Finger Open and Close – 5 repetitions\n2. Finger Spreading and Closing – 5 repetitions\n3. Thumb-to-Fingertip Touch – 1 round\nMedicine Prescription: None included in this sample.',
        status: 'verified',
        isDemo: true,
        demoLabel: 'FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.',
        createdAt: isoDay(5),
      },
    ],
    extractedInstructions: [
      {
        id: demoExtractionId,
        documentId: demoDocId,
        patientId: patientProfileId,
        patientNameInDoc: 'Ananya Kumar',
        documentDateInDoc: dateOnly(-5),
        doctorInstructions:
          'Perform gentle finger mobility exercises within a pain-free range: Finger Open and Close (5 reps), Finger Spreading and Closing (5 reps), and Thumb-to-Fingertip Touch (1 round).',
        exercises: [
          {
            name: 'Finger Open and Close',
            repetitions: '5 repetitions',
            duration: '3 minutes',
            frequency: 'Twice daily',
            uncertain: false,
            mappedExerciseType: 'finger_open_close',
          },
          {
            name: 'Finger Spreading and Closing',
            repetitions: '5 repetitions',
            duration: '3 minutes',
            frequency: 'Twice daily',
            uncertain: false,
            mappedExerciseType: 'finger_spread_close',
          },
          {
            name: 'Thumb-to-Fingertip Touch',
            repetitions: '1 round (all 4 fingers)',
            duration: '2 minutes',
            frequency: 'Twice daily',
            uncertain: false,
            mappedExerciseType: 'thumb_fingertip_touch',
          },
        ],
        medicines: [],
        precautions: 'Move within comfortable, pain-free range. Stop immediately if sharp pain or swelling occurs.',
        restrictions: 'Avoid forced stretching or heavy gripping.',
        followUpInstructions: 'Follow-up physiotherapy review in 7 days.',
        uncertainFields: [],
        rawOcrText:
          'FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION. Patient: Ananya Kumar (RH-DEMO-001), Age 28. Condition: Finger stiffness and reduced finger mobility. Exercises: Finger Open and Close - 5 repetitions; Finger Spreading and Closing - 5 repetitions; Thumb-to-Fingertip Touch - 1 round. No medicine prescription.',
        safetyNote: 'FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.',
        aiModel: 'demo-seed',
        createdAt: isoDay(5),
      },
    ],
    doctorApprovals: [
      {
        id: 'apr_demo_001',
        documentId: demoDocId,
        instructionId: demoExtractionId,
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        doctorName: 'Dr. Kavitha Raman (Demo Clinician – Fictional Account)',
        decision: 'approved',
        approvedInstructions:
          'Approved demo plan: Finger Open and Close (5 reps), Finger Spreading and Closing (5 reps), Thumb-to-Fingertip Touch (1 round). No medicines prescribed.',
        changesMade: 'Verified all 3 exercises from fictional sample physiotherapy note.',
        clinicianNotes: 'FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.',
        precautions: 'Stop exercise immediately if pain rises above comfort or swelling appears.',
        approvedAt: isoDay(4),
        revisionHistory: [
          {
            timestamp: isoDay(5),
            actor: 'AI Document Extractor',
            action: 'Extracted structured instructions',
            note: 'Identified 3 exercises and 0 medications from sample document.',
          },
          {
            timestamp: isoDay(4),
            actor: 'Dr. Kavitha Raman (Demo Clinician)',
            action: 'Approved treatment plan',
            note: 'Activated 3 guided finger exercises for home monitoring.',
          },
        ],
      },
    ],
    exercisePlans: [
      {
        id: 'plan_demo_open_close',
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        sourceDocumentId: demoDocId,
        title: 'Finger Open and Close',
        exerciseType: 'finger_open_close',
        targetReps: 5,
        sets: 1,
        frequency: 'Twice daily',
        durationMinutes: 3,
        instructions: 'Open your palm smoothly until fingers are comfortably extended, then gently close into a relaxed fist.',
        precautions: 'Keep movement slow and stop if you feel sharp joint pain.',
        status: 'active',
        verifiedByDoctorName: 'Dr. Kavitha Raman (Demo Clinician)',
        approvedAt: isoDay(4),
        simplifiedEn:
          'Slowly open your hand wide like a gentle wave, pause for one second, and softly close your fingers without squeezing tightly. Repeat 5 times.',
        simplifiedTa:
          'உங்கள் உள்ளங்கையை மெதுவாகத் திறந்து விரல்களை நீட்டவும். ஒரு வினாடி நிறுத்தி, வலியின்றி மென்மையாக விரல்களை மடக்கவும். இதை 5 முறை செய்யவும்.',
        isDemo: true,
      },
      {
        id: 'plan_demo_spread_close',
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        sourceDocumentId: demoDocId,
        title: 'Finger Spreading and Closing',
        exerciseType: 'finger_spread_close',
        targetReps: 5,
        sets: 1,
        frequency: 'Twice daily',
        durationMinutes: 3,
        instructions: 'Spread all fingers apart comfortably, hold briefly, then bring fingers smoothly back together.',
        precautions: 'Avoid forcing finger abduction beyond comfortable mobility.',
        status: 'active',
        verifiedByDoctorName: 'Dr. Kavitha Raman (Demo Clinician)',
        approvedAt: isoDay(4),
        simplifiedEn:
          'Keep your palm facing the camera, gently fan your fingers apart as far as is comfortable, then bring them neatly side-by-side. Repeat 5 times.',
        simplifiedTa:
          'உங்கள் விரல்களை மெதுவாகப் பிரித்து அகற்றவும், பின்னர் சௌகரியமாக மீண்டும் ஒன்றாகச் சேர்க்கவும். இதை 5 முறை செய்யவும்.',
        isDemo: true,
      },
      {
        id: 'plan_demo_thumb_touch',
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        sourceDocumentId: demoDocId,
        title: 'Thumb-to-Fingertip Touch',
        exerciseType: 'thumb_fingertip_touch',
        targetReps: 4,
        sets: 1,
        frequency: 'Twice daily',
        durationMinutes: 2,
        instructions: 'Touch thumb tip sequentially to index, middle, ring, and little fingertips (1 full round = 4 touches).',
        precautions: 'Release gently between each finger touch without rushing.',
        status: 'active',
        verifiedByDoctorName: 'Dr. Kavitha Raman (Demo Clinician)',
        approvedAt: isoDay(4),
        simplifiedEn:
          'Gently tap your thumb tip to your index finger tip, then middle, ring, and pinky fingers—making a light circle each time for 1 complete round.',
        simplifiedTa:
          'உங்கள் கட்டைவிரல் நுனியை ஆள்காட்டி விரல், நடுவிரல், மோதிர விரல் மற்றும் சுண்டு விரல் நுனிகளில் வரிசையாக மெதுவாகத் தொடவும் (1 சுற்று).',
        isDemo: true,
      },
      {
        id: 'plan_demo_individual_bend',
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        sourceDocumentId: demoDocId,
        title: 'Individual Finger Bending & Straightening',
        exerciseType: 'individual_finger_bend',
        targetReps: 5,
        sets: 1,
        frequency: 'Optional warm-up',
        durationMinutes: 3,
        instructions: 'Bend and straighten the index finger gently while keeping the wrist steady.',
        precautions: 'Only perform within your comfortable, pain-free flexion arc.',
        status: 'active',
        verifiedByDoctorName: 'Dr. Kavitha Raman (Demo Clinician)',
        approvedAt: isoDay(4),
        simplifiedEn:
          'Hold your hand steady and slowly bend one finger down toward your palm, then straighten it back up comfortably 5 times.',
        simplifiedTa:
          'கையை நிலையாக வைத்து, ஒரு விரலை மட்டும் மெதுவாக உள்ளங்கையை நோக்கி வளைத்து, பின்னர் நேராக்கவும். 5 முறை செய்யவும்.',
        isDemo: true,
      },
    ],
    exerciseSessions: [
      {
        id: 'ses_demo_001',
        patientId: patientProfileId,
        planId: 'plan_demo_open_close',
        exerciseType: 'finger_open_close',
        exerciseName: 'Finger Open and Close',
        startedAt: isoDay(3),
        endedAt: isoDay(3),
        durationSeconds: 112,
        targetReps: 5,
        completedReps: 5,
        validCycles: 5,
        accuracySummary: '5/5 smooth full cycles tracked',
        status: 'completed',
        feedbackLog: ['Good movement!', 'Repetition completed.'],
        handSide: 'Right',
        avgSpreadRatio: 0.78,
        avgFlexionAngle: 158,
        createdAt: isoDay(3),
      },
      {
        id: 'ses_demo_002',
        patientId: patientProfileId,
        planId: 'plan_demo_spread_close',
        exerciseType: 'finger_spread_close',
        exerciseName: 'Finger Spreading and Closing',
        startedAt: isoDay(2),
        endedAt: isoDay(2),
        durationSeconds: 98,
        targetReps: 5,
        completedReps: 5,
        validCycles: 5,
        accuracySummary: '5/5 spread cycles tracked',
        status: 'completed',
        feedbackLog: ['Good movement!', 'Repetition completed.'],
        handSide: 'Right',
        avgSpreadRatio: 0.84,
        avgFlexionAngle: 164,
        createdAt: isoDay(2),
      },
      {
        id: 'ses_demo_003',
        patientId: patientProfileId,
        planId: 'plan_demo_thumb_touch',
        exerciseType: 'thumb_fingertip_touch',
        exerciseName: 'Thumb-to-Fingertip Touch',
        startedAt: isoDay(1),
        endedAt: isoDay(1),
        durationSeconds: 74,
        targetReps: 4,
        completedReps: 4,
        validCycles: 4,
        accuracySummary: '1 full round (4 fingertip touches)',
        status: 'completed',
        feedbackLog: ['Index touch detected', 'Middle touch detected', 'Ring touch detected', 'Little touch detected'],
        handSide: 'Right',
        avgSpreadRatio: 0.72,
        avgFlexionAngle: 152,
        createdAt: isoDay(1),
      },
    ],
    // Unapproved demo placeholder only; no active/invented prescription until doctor approves
    medicineSchedules: [buildDemoPlaceholderMedicine(patientProfileId, doctorProfileId)],
    medicineConfirmations: [],
    foodSchedules: buildDefaultDemoFoodSchedules(patientProfileId),
    foodConfirmations: [],
    painReports: [
      {
        id: 'pain_demo_001',
        patientId: patientProfileId,
        painLevel: 4,
        location: 'Right index & middle MCP joints',
        timingContext: 'before_exercise',
        swelling: false,
        discomfort: true,
        fatigue: false,
        difficultyPerforming: true,
        comments: 'Morning stiffness noted prior to warm-up (Demo log).',
        safetyAlertTriggered: false,
        createdAt: isoDay(3),
      },
      {
        id: 'pain_demo_002',
        patientId: patientProfileId,
        painLevel: 3,
        location: 'Right finger joints',
        timingContext: 'after_exercise',
        swelling: false,
        discomfort: false,
        fatigue: false,
        difficultyPerforming: false,
        comments: 'Mobility felt looser after gentle open/close repetitions (Demo log).',
        safetyAlertTriggered: false,
        createdAt: isoDay(2),
      },
      {
        id: 'pain_demo_003',
        patientId: patientProfileId,
        painLevel: 2,
        location: 'Right hand',
        timingContext: 'after_exercise',
        swelling: false,
        discomfort: false,
        fatigue: false,
        difficultyPerforming: false,
        comments: 'Completed thumb-to-fingertip round comfortably (Demo log).',
        safetyAlertTriggered: false,
        createdAt: isoDay(1),
      },
    ],
    appointments: [
      {
        id: 'apt_demo_001',
        patientId: patientProfileId,
        doctorId: doctorProfileId,
        doctorName: 'Dr. Kavitha Raman (Demo Clinician – Fictional Account)',
        title: 'Post-Discharge Finger Mobility Follow-Up',
        scheduledDate: dateOnly(3),
        scheduledTime: '10:30 AM',
        locationOrType: 'Video & Clinical Review (Demo)',
        status: 'upcoming',
        prepSummaryNotes: 'Bring your Digital Recovery Passport summary and latest pain log.',
        followUpReminders: [
          'Review completed Finger Open & Close repetition trend',
          'Share morning stiffness ratings before/after sessions',
          'Upload any updated outpatient physiotherapy notes',
        ],
        createdAt: isoDay(4),
      },
    ],
    caregiverAccess: [
      {
        id: 'cga_demo_001',
        patientId: patientProfileId,
        caregiverEmail: 'priya.demo@rehabmate.example',
        caregiverUserId: caregiverUserId,
        caregiverName: 'Priya Kumar (Demo Caregiver)',
        relationship: 'Sister',
        permissions: {
          viewExercises: true,
          viewMedicines: true,
          viewPain: true,
          viewAppointments: true,
          viewAnalytics: true,
        },
        status: 'active',
        createdAt: isoDay(5),
      },
    ],
    notifications: [
      {
        id: 'not_demo_001',
        userId: patientUserId,
        type: 'approval',
        title: 'Exercise Plan Verified by Demo Clinician',
        message: 'Dr. Kavitha Raman approved your 3 sample finger rehabilitation exercises from your discharge note.',
        read: false,
        createdAt: isoDay(4),
        linkPage: 'exercise-plan',
      },
      {
        id: 'not_demo_002',
        userId: patientUserId,
        type: 'appointment',
        title: 'Upcoming Follow-Up Review',
        message: 'Post-Discharge Finger Mobility Follow-Up is scheduled in 3 days at 10:30 AM.',
        read: false,
        createdAt: isoDay(1),
        linkPage: 'appointments',
      },
    ],
    gapLogs: [
      {
        id: 'gap_demo_001',
        patientId: patientProfileId,
        missedItemType: 'exercise',
        missedItemTitle: 'Evening Finger Spreading & Closing',
        missedDate: dateOnly(-2),
        reason: 'Tired',
        note: 'Long workday; shifted evening session to next morning.',
        suggestedReminderTime: '09:00 AM',
        createdAt: isoDay(2),
      },
    ],
    passportShares: [],
  };
}

export function buildDefaultDemoFoodSchedules(patientId: string): FoodScheduleItem[] {
  const nowIso = new Date().toISOString();
  const defaults: Array<{ mealName: string; scheduledTime: string; reminderMessage: string }> = [
    { mealName: 'Wake-up water', scheduledTime: '6:30 AM', reminderMessage: 'Drink a glass of water' },
    { mealName: 'Breakfast', scheduledTime: '8:00 AM', reminderMessage: 'Time for breakfast' },
    { mealName: 'Mid-morning snack', scheduledTime: '10:30 AM', reminderMessage: 'Have a healthy snack' },
    { mealName: 'Lunch', scheduledTime: '1:00 PM', reminderMessage: 'Time for lunch' },
    { mealName: 'Evening snack', scheduledTime: '4:30 PM', reminderMessage: 'Have an evening snack' },
    { mealName: 'Dinner', scheduledTime: '7:30 PM', reminderMessage: 'Time for dinner' },
    { mealName: 'Bedtime', scheduledTime: '9:30 PM', reminderMessage: 'Prepare for sleep' },
  ];
  return defaults.map((item) => ({
    id: makeId('food'),
    patientId,
    mealName: item.mealName,
    scheduledTime: item.scheduledTime,
    reminderMessage: item.reminderMessage,
    active: true,
    isDemoDefault: true,
    createdAt: nowIso,
  }));
}

export function buildDemoPlaceholderMedicine(
  patientId: string,
  doctorId: string
): MedicineSchedule {
  return {
    id: makeId('med'),
    patientId,
    doctorId,
    verifiedByDoctorName: 'Doctor Approval Required',
    medicineName: 'Sample Medicine (DEMO ONLY)',
    dosage: 'Not specified',
    numberOfTablets: 'Not specified',
    timing: 'Awaiting doctor instructions',
    frequency: 'Awaiting doctor instructions',
    startDate: '',
    endDate: '',
    foodInstruction: 'awaiting_doctor',
    relatedMeal: '',
    specialInstructions: 'Doctor Approval Required before activating medicine reminders.',
    notes: 'Doctor Approval Required',
    verified: false,
    approvalStatus: 'pending_doctor',
    isDemoPlaceholder: true,
    createdAt: new Date().toISOString(),
  };
}

export function ensureDailyConfirmationsForPatient(
  store: DatabaseState,
  patientId: string,
  localDate: string
): boolean {
  let changed = false;

  // Ensure recurring daily confirmation for each active food schedule
  const patientFood = store.foodSchedules.filter((f) => f.patientId === patientId && f.active);
  for (const item of patientFood) {
    const exists = store.foodConfirmations.some(
      (c) => c.foodScheduleId === item.id && c.reminderDate === localDate
    );
    if (!exists) {
      store.foodConfirmations.push({
        id: makeId('fcf'),
        foodScheduleId: item.id,
        patientId,
        mealName: item.mealName,
        reminderMessage: item.reminderMessage,
        reminderDate: localDate,
        scheduledTime: item.scheduledTime,
        status: 'pending',
      });
      changed = true;
    }
  }

  // Ensure recurring daily confirmation ONLY for doctor-approved active medicines within date range
  const approvedMeds = store.medicineSchedules.filter((m) => {
    if (m.patientId !== patientId) return false;
    if (!m.verified) return false;
    if (m.approvalStatus === 'pending_doctor' || m.approvalStatus === 'rejected') return false;
    if (m.startDate && localDate < m.startDate) return false;
    if (m.endDate && localDate > m.endDate) return false;
    return true;
  });

  for (const med of approvedMeds) {
    const exists = store.medicineConfirmations.some(
      (c) => c.scheduleId === med.id && c.reminderDate === localDate
    );
    if (!exists) {
      store.medicineConfirmations.unshift({
        id: makeId('mcf'),
        scheduleId: med.id,
        patientId,
        medicineName: med.medicineName,
        dosage: med.dosage,
        numberOfTablets: med.numberOfTablets,
        foodInstruction: med.foodInstruction,
        relatedMeal: med.relatedMeal,
        specialInstructions: med.specialInstructions || med.notes,
        reminderDate: localDate,
        scheduledTime: med.timing,
        status: 'pending',
      });
      changed = true;
    }
  }

  return changed;
}

let cachedState: DatabaseState | null = null;

export function loadStore(): DatabaseState {
  if (cachedState) return cachedState;
  ensureDirectories();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      let migrated = false;

      if (!Array.isArray(parsed.foodSchedules)) {
        parsed.foodSchedules = [];
        for (const pt of parsed.patientProfiles || []) {
          parsed.foodSchedules.push(...buildDefaultDemoFoodSchedules(pt.id));
        }
        migrated = true;
      }
      if (!Array.isArray(parsed.foodConfirmations)) {
        parsed.foodConfirmations = [];
        migrated = true;
      }
      if (
        Array.isArray(parsed.patientProfiles) &&
        parsed.patientProfiles.some((p) => p.id === 'pat_demo_rh_001') &&
        !parsed.medicineSchedules.some((m) => m.patientId === 'pat_demo_rh_001')
      ) {
        parsed.medicineSchedules.unshift(
          buildDemoPlaceholderMedicine('pat_demo_rh_001', 'doc_demo_kavitha')
        );
        migrated = true;
      }

      if (!parsed.exerciseVideos || typeof parsed.exerciseVideos !== 'object') {
        parsed.exerciseVideos = {};
        migrated = true;
      }

      cachedState = parsed;
      if (migrated) {
        saveStore(cachedState);
      }
      return cachedState;
    } catch {
      // Rebuild seed if corrupted
    }
  }
  cachedState = buildSeedState();
  saveStore(cachedState);
  return cachedState;
}

export function saveStore(state: DatabaseState): void {
  ensureDirectories();
  cachedState = state;
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
