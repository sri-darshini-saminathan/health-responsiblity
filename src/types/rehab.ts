export type UserRole = 'patient' | 'doctor' | 'caregiver';

export type AppPage =
  | 'landing'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'patient-profile'
  | 'medical-records'
  | 'upload-document'
  | 'ai-extraction'
  | 'doctor-dashboard'
  | 'doctor-verification'
  | 'exercise-plan'
  | 'exercise-monitoring'
  | 'medicine-reminders'
  | 'pain-tracking'
  | 'recovery-analytics'
  | 'recovery-gap-detector'
  | 'recovery-passport'
  | 'caregiver-dashboard'
  | 'appointments'
  | 'settings';

export type FingerExerciseType =
  | 'finger_open_close'
  | 'finger_spread_close'
  | 'thumb_fingertip_touch'
  | 'individual_finger_bend';

export type DocumentCategory =
  | 'Prescription'
  | 'Discharge Summary'
  | 'X-Ray Report'
  | 'MRI Report'
  | 'CT Scan Report'
  | 'Operation Record'
  | 'Physiotherapy Report'
  | 'Laboratory Report'
  | 'Medical Test Report'
  | 'Previous Exercise Instructions';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  emailVerified: boolean;
  avatarUrl?: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface PatientProfile {
  id: string;
  userId: string;
  patientCode: string;
  fullName: string;
  age: number;
  dob: string;
  gender?: string;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  medicalConditions: string;
  previousSurgeries: string;
  allergies: string;
  currentMedications: string;
  medicalLimitations: string;
  rehabHistory: string;
  preferredLanguage: 'en' | 'ta';
  assignedDoctorId: string;
  assignedDoctorName: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  fullName: string;
  specialty: string;
  clinicName: string;
  licenseLabel: string;
  bio: string;
  avatarUrl?: string;
  isDemo?: boolean;
}

export interface CaregiverProfile {
  id: string;
  userId: string;
  fullName: string;
  relationship: string;
  phone: string;
  email: string;
  isDemo?: boolean;
}

export interface MedicalDocument {
  id: string;
  patientId: string;
  uploadedBy: string;
  title: string;
  category: DocumentCategory;
  documentDate: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  rawTextContent?: string;
  status: 'uploaded' | 'ai_extracted' | 'pending_doctor' | 'verified' | 'rejected';
  isDemo?: boolean;
  demoLabel?: string;
  createdAt: string;
}

export interface ExtractedExerciseItem {
  name: string;
  repetitions: string;
  duration: string;
  frequency: string;
  uncertain: boolean;
  mappedExerciseType?: FingerExerciseType | 'other';
}

export interface ExtractedMedicineItem {
  name: string;
  dosage: string;
  timing: string;
  frequency: string;
  uncertain: boolean;
}

export interface ExtractedInstruction {
  id: string;
  documentId: string;
  patientId: string;
  patientNameInDoc: string;
  documentDateInDoc: string;
  doctorInstructions: string;
  exercises: ExtractedExerciseItem[];
  medicines: ExtractedMedicineItem[];
  precautions: string;
  restrictions: string;
  followUpInstructions: string;
  uncertainFields: string[];
  rawOcrText: string;
  safetyNote: string;
  aiModel: string;
  createdAt: string;
}

export interface DoctorRevision {
  timestamp: string;
  actor: string;
  action: string;
  note: string;
}

export interface DoctorApproval {
  id: string;
  documentId: string;
  instructionId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  decision: 'approved' | 'edited' | 'rejected';
  approvedInstructions: string;
  changesMade: string;
  clinicianNotes: string;
  precautions: string;
  approvedAt: string;
  revisionHistory: DoctorRevision[];
}

export interface ExercisePlan {
  id: string;
  patientId: string;
  doctorId: string;
  sourceDocumentId?: string;
  title: string;
  exerciseType: FingerExerciseType;
  targetReps: number;
  sets: number;
  frequency: string;
  durationMinutes: number;
  scheduledTime?: string;
  snoozedUntil?: string;
  instructions: string;
  precautions: string;
  status: 'active' | 'paused' | 'completed';
  verifiedByDoctorName: string;
  approvedAt: string;
  simplifiedEn?: string;
  simplifiedTa?: string;
  isDemo?: boolean;
}

export interface ExerciseSession {
  id: string;
  patientId: string;
  planId: string;
  exerciseType: FingerExerciseType;
  exerciseName: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  targetReps: number;
  completedReps: number;
  validCycles: number;
  accuracySummary: string;
  status: 'completed' | 'paused_pain' | 'incomplete' | 'skipped';
  feedbackLog: string[];
  handSide: 'Left' | 'Right' | 'Both';
  avgSpreadRatio?: number;
  avgFlexionAngle?: number;
  createdAt: string;
}

export type FoodInstructionType =
  | 'before_food'
  | 'after_food'
  | 'with_food'
  | 'independent'
  | 'awaiting_doctor';

export type MedicineApprovalStatus = 'pending_doctor' | 'approved' | 'rejected';

export interface MedicineSchedule {
  id: string;
  patientId: string;
  doctorId: string;
  verifiedByDoctorName: string;
  medicineName: string;
  dosage: string;
  numberOfTablets?: string;
  timing: string;
  frequency: string;
  startDate: string;
  endDate?: string;
  foodInstruction?: FoodInstructionType;
  relatedMeal?: string;
  specialInstructions?: string;
  notes: string;
  verified: boolean;
  approvalStatus?: MedicineApprovalStatus;
  isDemoPlaceholder?: boolean;
  createdAt: string;
}

export interface MedicineConfirmation {
  id: string;
  scheduleId: string;
  patientId: string;
  medicineName: string;
  dosage: string;
  numberOfTablets?: string;
  foodInstruction?: FoodInstructionType;
  relatedMeal?: string;
  specialInstructions?: string;
  reminderDate: string;
  scheduledTime: string;
  status: 'taken' | 'missed' | 'skipped' | 'pending';
  confirmedAt?: string;
  snoozedUntil?: string;
  reason?: string;
}

export interface FoodScheduleItem {
  id: string;
  patientId: string;
  mealName: string;
  scheduledTime: string;
  reminderMessage: string;
  active: boolean;
  isDemoDefault?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface FoodConfirmation {
  id: string;
  foodScheduleId: string;
  patientId: string;
  mealName: string;
  reminderMessage: string;
  reminderDate: string;
  scheduledTime: string;
  status: 'completed' | 'missed' | 'skipped' | 'pending';
  confirmedAt?: string;
  snoozedUntil?: string;
  reason?: string;
}

export interface PainReport {
  id: string;
  patientId: string;
  painLevel: number;
  location: string;
  timingContext: 'before_exercise' | 'after_exercise' | 'resting';
  swelling: boolean;
  discomfort: boolean;
  fatigue: boolean;
  difficultyPerforming: boolean;
  imageUrl?: string;
  comments: string;
  safetyAlertTriggered: boolean;
  createdAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  locationOrType: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  prepSummaryNotes: string;
  followUpReminders: string[];
  createdAt: string;
}

export interface CaregiverAccess {
  id: string;
  patientId: string;
  caregiverEmail: string;
  caregiverUserId?: string;
  caregiverName: string;
  relationship: string;
  permissions: {
    viewExercises: boolean;
    viewMedicines: boolean;
    viewPain: boolean;
    viewAppointments: boolean;
    viewAnalytics: boolean;
  };
  status: 'active' | 'revoked';
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'exercise' | 'medicine' | 'missed' | 'approval' | 'appointment' | 'pain_alert';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  linkPage?: AppPage;
}

export interface GapLog {
  id: string;
  patientId: string;
  missedItemType: 'exercise' | 'medicine';
  missedItemTitle: string;
  missedDate: string;
  reason: 'Forgot' | 'Busy' | 'Pain' | 'Tired' | 'Technical issue' | 'Other';
  note: string;
  suggestedReminderTime: string;
  createdAt: string;
}

export interface PassportShare {
  id: string;
  patientId: string;
  shareCode: string;
  recipientLabel: string;
  expiresAt: string;
  createdAt: string;
}

export interface ExerciseVideoRecord {
  exerciseType: FingerExerciseType;
  fileName: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  unavailable?: boolean;
}

export interface ExerciseDemoVideoInfo {
  exerciseType: FingerExerciseType;
  available: boolean;
  url: string | null;
  mimeType: string;
  fileName: string;
  isCustomUpload: boolean;
  uploadedByName?: string;
  uploadedAt?: string;
}

export interface RecoveryWorkspaceData {
  patientProfile: PatientProfile | null;
  assignedPatients?: PatientProfile[];
  doctorProfile?: DoctorProfile | null;
  caregiverAccessList: CaregiverAccess[];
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
  notifications: AppNotification[];
  gapLogs: GapLog[];
  passportShares: PassportShare[];
  exerciseDemoVideos?: Record<FingerExerciseType, ExerciseDemoVideoInfo>;
  integrationStatus: {
    geminiConfigured: boolean;
    persistenceMode: string;
    firebaseProvisioned: boolean;
  };
}
