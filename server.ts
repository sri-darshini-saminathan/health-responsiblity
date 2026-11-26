import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  extractMedicalDocumentWithGemini,
  simplifyVerifiedInstructionWithGemini,
} from './server/ai.ts';
import {
  buildDefaultDemoFoodSchedules,
  ensureDailyConfirmationsForPatient,
  hashPassword,
  loadStore,
  makeId,
  saveStore,
  UPLOADS_DIR,
  verifyPassword,
  type DatabaseState,
  type StoredUser,
} from './server/store.ts';
import { normalizeScheduleTime } from './src/utils/scheduleReminders.ts';
import type {
  Appointment,
  AuthUser,
  CaregiverAccess,
  DoctorApproval,
  DocumentCategory,
  ExerciseDemoVideoInfo,
  ExercisePlan,
  ExerciseSession,
  ExerciseVideoRecord,
  ExtractedInstruction,
  FingerExerciseType,
  FoodConfirmation,
  FoodInstructionType,
  FoodScheduleItem,
  GapLog,
  MedicalDocument,
  MedicineConfirmation,
  MedicineSchedule,
  PainReport,
  PassportShare,
  PatientProfile,
  RecoveryWorkspaceData,
  UserRole,
} from './src/types/rehab.ts';

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function signToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.userId || !parsed.role || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeAuthUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
    emailVerified: user.emailVerified,
    avatarUrl: user.avatarUrl,
    isDemo: user.isDemo,
    createdAt: user.createdAt,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === payload.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  req.authUser = user;
  next();
}

function resolveAuthorizedPatient(
  store: DatabaseState,
  user: StoredUser,
  requestedPatientId?: string
): { patient: PatientProfile | null; caregiverGrant: CaregiverAccess | null; error?: string } {
  if (user.role === 'patient') {
    const patient = store.patientProfiles.find((p) => p.userId === user.id) || null;
    if (!patient) return { patient: null, caregiverGrant: null, error: 'Patient profile not found.' };
    if (requestedPatientId && requestedPatientId !== patient.id) {
      return { patient: null, caregiverGrant: null, error: 'Access denied to another patient record.' };
    }
    return { patient, caregiverGrant: null };
  }

  if (user.role === 'doctor') {
    const doctor = store.doctorProfiles.find((d) => d.userId === user.id);
    if (!doctor) return { patient: null, caregiverGrant: null, error: 'Clinician profile not found.' };
    const assigned = store.patientProfiles.filter((p) => p.assignedDoctorId === doctor.id);
    if (requestedPatientId) {
      const match = assigned.find((p) => p.id === requestedPatientId) || null;
      if (!match) return { patient: null, caregiverGrant: null, error: 'Patient is not assigned to your clinician account.' };
      return { patient: match, caregiverGrant: null };
    }
    return { patient: assigned[0] || null, caregiverGrant: null };
  }

  // Caregiver
  const grants = store.caregiverAccess.filter(
    (g) =>
      g.status === 'active' &&
      (g.caregiverUserId === user.id || g.caregiverEmail.toLowerCase() === user.email.toLowerCase())
  );
  if (grants.length === 0) {
    return { patient: null, caregiverGrant: null };
  }
  const activeGrant = requestedPatientId
    ? grants.find((g) => g.patientId === requestedPatientId) || null
    : grants[0];
  if (!activeGrant) {
    return { patient: null, caregiverGrant: null, error: 'Caregiver access has not been granted for this patient.' };
  }
  const patient = store.patientProfiles.find((p) => p.id === activeGrant.patientId) || null;
  return { patient, caregiverGrant: activeGrant };
}

function safeUploadPath(fileName: string): string | null {
  const resolved = path.resolve(UPLOADS_DIR, path.basename(fileName));
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const safeExt = ['.pdf', '.jpg', '.jpeg', '.png', '.txt'].includes(ext) ? ext : '.bin';
    cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'text/plain'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, PNG, and TXT files are supported.'));
    }
  },
});

const VALID_EXERCISE_TYPES: FingerExerciseType[] = [
  'finger_open_close',
  'finger_spread_close',
  'thumb_fingertip_touch',
  'individual_finger_bend',
];

function isValidExerciseType(value: string): value is FingerExerciseType {
  return (VALID_EXERCISE_TYPES as string[]).includes(value);
}

const videoUploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ext === '.webm' || file.mimetype === 'video/webm' ? '.webm' : '.mp4';
    cb(null, `exvideo_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const videoUpload = multer({
  storage: videoUploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedMime = ['video/mp4', 'video/webm'];
    const allowedExt = ['.mp4', '.webm'];
    if (allowedMime.includes(file.mimetype) && allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported video format. Please upload an MP4 (.mp4) or WebM (.webm) video file.'));
    }
  },
});

function buildExerciseDemoVideosPayload(
  store: DatabaseState
): Record<FingerExerciseType, ExerciseDemoVideoInfo> {
  const result = {} as Record<FingerExerciseType, ExerciseDemoVideoInfo>;
  const map = store.exerciseVideos || {};

  for (const exType of VALID_EXERCISE_TYPES) {
    const rec = map[exType];
    if (rec?.unavailable) {
      result[exType] = {
        exerciseType: exType,
        available: false,
        url: null,
        mimeType: '',
        fileName: '',
        isCustomUpload: false,
      };
      continue;
    }

    if (rec?.fileName) {
      const customPath = safeUploadPath(rec.fileName);
      if (customPath && fs.existsSync(customPath)) {
        result[exType] = {
          exerciseType: exType,
          available: true,
          url: `/api/exercise-videos/${exType}/stream?v=${encodeURIComponent(rec.uploadedAt)}`,
          mimeType: rec.mimeType || 'video/mp4',
          fileName: rec.originalName || rec.fileName,
          isCustomUpload: true,
          uploadedByName: rec.uploadedByName,
          uploadedAt: rec.uploadedAt,
        };
        continue;
      }
    }

    const defaultFileName = `${exType}.mp4`;
    const defaultDiskPath = path.resolve(process.cwd(), 'public/videos/exercise-guide', defaultFileName);
    if (fs.existsSync(defaultDiskPath)) {
      result[exType] = {
        exerciseType: exType,
        available: true,
        url: `/videos/exercise-guide/${defaultFileName}`,
        mimeType: 'video/mp4',
        fileName: defaultFileName,
        isCustomUpload: false,
      };
    } else {
      result[exType] = {
        exerciseType: exType,
        available: false,
        url: null,
        mimeType: '',
        fileName: '',
        isCustomUpload: false,
      };
    }
  }

  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Serve MediaPipe WASM files locally from node_modules to guarantee version parity
  const mediapipeWasmDir = path.resolve(process.cwd(), 'node_modules/@mediapipe/tasks-vision/wasm');
  if (fs.existsSync(mediapipeWasmDir)) {
    app.use('/mediapipe-wasm', express.static(mediapipeWasmDir));
  }

  // Serve default exercise demonstration videos directly with byte-range support
  const exerciseVideosPublicDir = path.resolve(process.cwd(), 'public/videos');
  if (fs.existsSync(exerciseVideosPublicDir)) {
    app.use('/videos', express.static(exerciseVideosPublicDir));
  }

  app.get('/api/health', (_req, res) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      geminiConfigured: hasGemini,
      persistenceMode: 'Local Express Persistent Store (Firebase setup declined)',
      firebaseProvisioned: false,
    });
  });

  // Authentication Routes
  app.post('/api/auth/register', (req, res) => {
    const { email, password, fullName, role, age, phone, preferredLanguage, specialty, relationship } = req.body as {
      email?: string;
      password?: string;
      fullName?: string;
      role?: UserRole;
      age?: number;
      phone?: string;
      preferredLanguage?: 'en' | 'ta';
      specialty?: string;
      relationship?: string;
    };

    if (!email || !password || !fullName || !role) {
      res.status(400).json({ error: 'Email, password, full name, and role are required.' });
      return;
    }
    if (!['patient', 'doctor', 'caregiver'].includes(role)) {
      res.status(400).json({ error: 'Invalid user role.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const store = loadStore();
    const normalizedEmail = email.trim().toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = makeId('usr');
    const verificationCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const newUser: StoredUser = {
      id: userId,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      role,
      fullName: fullName.trim(),
      emailVerified: false,
      verificationToken: verificationCode,
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);

    if (role === 'patient') {
      const defaultDoctor = store.doctorProfiles[0];
      const patId = makeId('pat');
      const patientCode = `RH-${Math.floor(1000 + Math.random() * 9000)}`;
      store.patientProfiles.push({
        id: patId,
        userId,
        patientCode,
        fullName: fullName.trim(),
        age: typeof age === 'number' && age > 0 ? age : 30,
        dob: '1996-01-01',
        gender: '',
        phone: phone?.trim() || '',
        email: normalizedEmail,
        address: '',
        emergencyContact: '',
        medicalConditions: '',
        previousSurgeries: '',
        allergies: '',
        currentMedications: '',
        medicalLimitations: '',
        rehabHistory: '',
        preferredLanguage: preferredLanguage === 'ta' ? 'ta' : 'en',
        assignedDoctorId: defaultDoctor ? defaultDoctor.id : '',
        assignedDoctorName: defaultDoctor ? defaultDoctor.fullName : 'Unassigned',
        updatedAt: new Date().toISOString(),
      });
      store.foodSchedules.push(...buildDefaultDemoFoodSchedules(patId));
    } else if (role === 'doctor') {
      store.doctorProfiles.push({
        id: makeId('doc'),
        userId,
        fullName: fullName.trim(),
        specialty: specialty?.trim() || 'Rehabilitation & Physiotherapy',
        clinicName: 'REHABMATE Partner Clinic',
        licenseLabel: 'Clinician Account (Verification Pending)',
        bio: 'Authorized clinician workspace.',
      });
    } else if (role === 'caregiver') {
      store.caregiverProfiles.push({
        id: makeId('cg'),
        userId,
        fullName: fullName.trim(),
        relationship: relationship?.trim() || 'Family Caregiver',
        phone: phone?.trim() || '',
        email: normalizedEmail,
      });
      // Link any existing caregiverAccess invites by email
      for (const grant of store.caregiverAccess) {
        if (grant.caregiverEmail.toLowerCase() === normalizedEmail) {
          grant.caregiverUserId = userId;
        }
      }
    }

    saveStore(store);

    const token = signToken({
      userId: newUser.id,
      role: newUser.role,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      token,
      user: sanitizeAuthUser(newUser),
      verificationCodePreview: verificationCode,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });
    res.json({ token, user: sanitizeAuthUser(user) });
  });

  app.post('/api/auth/demo-login', (req, res) => {
    const { role } = req.body as { role?: UserRole };
    if (!role || !['patient', 'doctor', 'caregiver'].includes(role)) {
      res.status(400).json({ error: 'Demo role must be patient, doctor, or caregiver.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.isDemo && u.role === role);
    if (!user) {
      res.status(404).json({ error: 'Demo account unavailable.' });
      return;
    }
    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });
    res.json({ token, user: sanitizeAuthUser(user) });
  });

  app.post('/api/auth/verify-email', requireAuth, (req: AuthedRequest, res) => {
    const { code } = req.body as { code?: string };
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.emailVerified) {
      res.json({ user: sanitizeAuthUser(user) });
      return;
    }
    if (!code || (user.verificationToken && code.trim().toUpperCase() !== user.verificationToken)) {
      res.status(400).json({ error: 'Verification code does not match.' });
      return;
    }
    user.emailVerified = true;
    user.verificationToken = undefined;
    saveStore(store);
    res.json({ user: sanitizeAuthUser(user) });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const { email, newPassword } = req.body as { email?: string; newPassword?: string };
    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }
    const store = loadStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      res.json({ message: 'If an account matches that email, reset instructions are prepared.' });
      return;
    }
    if (user.isDemo) {
      res.status(403).json({ error: 'Demo sandbox account passwords cannot be overwritten.' });
      return;
    }
    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }
      user.passwordHash = hashPassword(newPassword);
      saveStore(store);
      res.json({ message: 'Password updated successfully. You may now sign in.' });
      return;
    }
    res.json({ message: 'Account verified. Enter a new password to complete your reset.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeAuthUser(req.authUser!) });
  });

  // Main authorized workspace endpoint
  app.get('/api/workspace', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = req.authUser!;
    const requestedPatientId = typeof req.query.patientId === 'string' ? req.query.patientId : undefined;
    const { patient, caregiverGrant, error } = resolveAuthorizedPatient(store, user, requestedPatientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }

    const doctorProfile =
      user.role === 'doctor' ? store.doctorProfiles.find((d) => d.userId === user.id) || null : null;
    const assignedPatients =
      user.role === 'doctor' && doctorProfile
        ? store.patientProfiles.filter((p) => p.assignedDoctorId === doctorProfile.id)
        : undefined;

    const pid = patient?.id;
    const localDate =
      typeof req.query.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.localDate)
        ? req.query.localDate
        : new Date().toISOString().slice(0, 10);

    if (pid) {
      const changed = ensureDailyConfirmationsForPatient(store, pid, localDate);
      if (changed) saveStore(store);
    }

    const isCaregiver = user.role === 'caregiver';
    const perms = caregiverGrant?.permissions;

    const payload: RecoveryWorkspaceData = {
      patientProfile: patient,
      assignedPatients,
      doctorProfile,
      caregiverAccessList: pid
        ? store.caregiverAccess.filter((c) => c.patientId === pid && (user.role !== 'caregiver' || c.id === caregiverGrant?.id))
        : [],
      medicalDocuments:
        pid && !isCaregiver ? store.medicalDocuments.filter((d) => d.patientId === pid) : [],
      extractedInstructions:
        pid && !isCaregiver ? store.extractedInstructions.filter((e) => e.patientId === pid) : [],
      doctorApprovals:
        pid && !isCaregiver ? store.doctorApprovals.filter((a) => a.patientId === pid) : [],
      exercisePlans:
        pid && (!isCaregiver || perms?.viewExercises)
          ? store.exercisePlans.filter((p) => p.patientId === pid)
          : [],
      exerciseSessions:
        pid && (!isCaregiver || perms?.viewExercises || perms?.viewAnalytics)
          ? store.exerciseSessions.filter((s) => s.patientId === pid)
          : [],
      medicineSchedules:
        pid && (!isCaregiver || perms?.viewMedicines)
          ? store.medicineSchedules.filter((m) => m.patientId === pid)
          : [],
      medicineConfirmations:
        pid && (!isCaregiver || perms?.viewMedicines || perms?.viewAnalytics)
          ? store.medicineConfirmations.filter((c) => c.patientId === pid)
          : [],
      foodSchedules:
        pid && (!isCaregiver || perms?.viewMedicines || perms?.viewAnalytics)
          ? store.foodSchedules.filter((f) => f.patientId === pid)
          : [],
      foodConfirmations:
        pid && (!isCaregiver || perms?.viewMedicines || perms?.viewAnalytics)
          ? store.foodConfirmations.filter((c) => c.patientId === pid)
          : [],
      painReports:
        pid && (!isCaregiver || perms?.viewPain || perms?.viewAnalytics)
          ? store.painReports.filter((r) => r.patientId === pid)
          : [],
      appointments:
        pid && (!isCaregiver || perms?.viewAppointments)
          ? store.appointments.filter((a) => a.patientId === pid)
          : [],
      notifications: store.notifications.filter((n) => n.userId === user.id),
      gapLogs:
        pid && (!isCaregiver || perms?.viewAnalytics)
          ? store.gapLogs.filter((g) => g.patientId === pid)
          : [],
      passportShares:
        pid && user.role === 'patient'
          ? store.passportShares.filter((s) => s.patientId === pid)
          : [],
      exerciseDemoVideos: buildExerciseDemoVideosPayload(store),
      integrationStatus: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        persistenceMode: 'Local Express Persistent Store (Firebase setup declined)',
        firebaseProvisioned: false,
      },
    };

    res.json(payload);
  });

  // Update Patient Profile
  app.put('/api/patient-profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can update their personal medical profile.' });
      return;
    }
    const store = loadStore();
    const profile = store.patientProfiles.find((p) => p.userId === user.id);
    if (!profile) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }

    const body = req.body as Partial<PatientProfile>;
    profile.fullName = typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : profile.fullName;
    profile.age = typeof body.age === 'number' && body.age > 0 ? body.age : profile.age;
    profile.dob = typeof body.dob === 'string' ? body.dob : profile.dob;
    profile.gender = typeof body.gender === 'string' ? body.gender : profile.gender;
    profile.phone = typeof body.phone === 'string' ? body.phone : profile.phone;
    profile.address = typeof body.address === 'string' ? body.address : profile.address;
    profile.emergencyContact = typeof body.emergencyContact === 'string' ? body.emergencyContact : profile.emergencyContact;
    profile.medicalConditions = typeof body.medicalConditions === 'string' ? body.medicalConditions : profile.medicalConditions;
    profile.previousSurgeries = typeof body.previousSurgeries === 'string' ? body.previousSurgeries : profile.previousSurgeries;
    profile.allergies = typeof body.allergies === 'string' ? body.allergies : profile.allergies;
    profile.currentMedications = typeof body.currentMedications === 'string' ? body.currentMedications : profile.currentMedications;
    profile.medicalLimitations = typeof body.medicalLimitations === 'string' ? body.medicalLimitations : profile.medicalLimitations;
    profile.rehabHistory = typeof body.rehabHistory === 'string' ? body.rehabHistory : profile.rehabHistory;
    profile.preferredLanguage = body.preferredLanguage === 'ta' ? 'ta' : 'en';
    profile.updatedAt = new Date().toISOString();

    const storedUser = store.users.find((u) => u.id === user.id);
    if (storedUser) storedUser.fullName = profile.fullName;

    saveStore(store);
    res.json({ patientProfile: profile });
  });

  // Medical Document Upload
  app.post('/api/documents/upload', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can upload medical records to their library.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }

    const { title, category, documentDate, rawTextContent } = req.body as {
      title?: string;
      category?: DocumentCategory;
      documentDate?: string;
      rawTextContent?: string;
    };

    const file = req.file;
    if (!file && (!rawTextContent || rawTextContent.trim().length === 0)) {
      res.status(400).json({ error: 'Please attach a PDF, JPG, PNG file or provide clinical document text.' });
      return;
    }

    let finalFileName = '';
    let mimeType = 'text/plain';
    let fileSize = 0;

    if (file) {
      finalFileName = file.filename;
      mimeType = file.mimetype;
      fileSize = file.size;
    } else if (rawTextContent) {
      finalFileName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.txt`;
      const targetPath = safeUploadPath(finalFileName);
      if (!targetPath) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }
      fs.writeFileSync(targetPath, rawTextContent, 'utf-8');
      fileSize = Buffer.byteLength(rawTextContent, 'utf-8');
    }

    const docId = makeId('doc');
    const newDoc: MedicalDocument = {
      id: docId,
      patientId: patient.id,
      uploadedBy: user.id,
      title: (title && title.trim()) || file?.originalname || 'Uploaded Medical Document',
      category: category || 'Physiotherapy Report',
      documentDate: documentDate || new Date().toISOString().slice(0, 10),
      fileName: finalFileName,
      mimeType,
      fileSize,
      fileUrl: `/api/documents/${docId}/file`,
      rawTextContent: rawTextContent || undefined,
      status: 'uploaded',
      createdAt: new Date().toISOString(),
    };

    store.medicalDocuments.unshift(newDoc);
    saveStore(store);
    res.status(201).json({ document: newDoc });
  });

  // Serve uploaded document safely with RBAC check
  app.get('/api/documents/:id/file', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = req.authUser!;
    if (user.role === 'caregiver') {
      res.status(403).json({ error: 'Caregivers cannot access raw medical documents.' });
      return;
    }

    const docRecord = store.medicalDocuments.find((d) => d.id === req.params.id);
    if (!docRecord) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const { error } = resolveAuthorizedPatient(store, user, docRecord.patientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }

    const filePath = safeUploadPath(docRecord.fileName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored file missing on server.' });
      return;
    }

    res.setHeader('Content-Type', docRecord.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${docRecord.fileName}"`);
    fs.createReadStream(filePath).pipe(res);
  });

  app.delete('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only the patient owner can delete documents.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const idx = store.medicalDocuments.findIndex((d) => d.id === req.params.id && d.patientId === patient?.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const [removed] = store.medicalDocuments.splice(idx, 1);
    const filePath = safeUploadPath(removed.fileName);
    if (filePath && fs.existsSync(filePath) && !removed.isDemo) {
      fs.unlinkSync(filePath);
    }
    store.extractedInstructions = store.extractedInstructions.filter((e) => e.documentId !== removed.id);
    saveStore(store);
    res.json({ deletedId: removed.id });
  });

  // AI Medical Document Extraction via Gemini 4 Hydrogen
  app.post('/api/documents/:id/extract', requireAuth, async (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = req.authUser!;
    const docRecord = store.medicalDocuments.find((d) => d.id === req.params.id);
    if (!docRecord) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const { patient, error } = resolveAuthorizedPatient(store, user, docRecord.patientId);
    if (error || !patient || user.role === 'caregiver') {
      res.status(403).json({ error: error || 'Access denied.' });
      return;
    }

    const filePath = safeUploadPath(docRecord.fileName);
    let fileBuffer: Buffer | undefined;
    let textContent = docRecord.rawTextContent || '';

    if (filePath && fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath);
      if (docRecord.mimeType === 'text/plain' || docRecord.mimeType === 'image/svg+xml') {
        textContent = textContent || raw.toString('utf-8');
      } else {
        fileBuffer = raw;
      }
    }

    try {
      const extracted = await extractMedicalDocumentWithGemini({
        fileBuffer,
        mimeType: docRecord.mimeType,
        textContent,
        fileName: docRecord.title,
      });

      const instructionRecord: ExtractedInstruction = {
        id: makeId('ext'),
        documentId: docRecord.id,
        patientId: patient.id,
        patientNameInDoc: extracted.patientNameInDoc,
        documentDateInDoc: extracted.documentDateInDoc,
        doctorInstructions: extracted.doctorInstructions,
        exercises: extracted.exercises,
        medicines: extracted.medicines,
        precautions: extracted.precautions,
        restrictions: extracted.restrictions,
        followUpInstructions: extracted.followUpInstructions,
        uncertainFields: extracted.uncertainFields,
        rawOcrText: extracted.rawOcrText,
        safetyNote: extracted.safetyNote,
        aiModel: extracted.aiModel,
        createdAt: new Date().toISOString(),
      };

      store.extractedInstructions = store.extractedInstructions.filter((e) => e.documentId !== docRecord.id);
      store.extractedInstructions.unshift(instructionRecord);
      docRecord.status = 'pending_doctor';

      // Notify assigned doctor
      const docProfile = store.doctorProfiles.find((d) => d.id === patient.assignedDoctorId);
      if (docProfile) {
        store.notifications.unshift({
          id: makeId('not'),
          userId: docProfile.userId,
          type: 'approval',
          title: 'New Medical Document Awaiting Verification',
          message: `${patient.fullName} uploaded "${docRecord.title}" for clinician review.`,
          read: false,
          createdAt: new Date().toISOString(),
          linkPage: 'doctor-verification',
        });
      }

      saveStore(store);
      res.json({ extracted: instructionRecord, document: docRecord });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract medical document via Gemini API.';
      res.status(502).json({ error: msg });
    }
  });

  // Doctor Document Verification & Plan Activation
  app.post('/api/doctor/verify/:documentId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only authorized doctors or physiotherapists can verify instructions.' });
      return;
    }
    const store = loadStore();
    const doctor = store.doctorProfiles.find((d) => d.userId === user.id);
    const docRecord = store.medicalDocuments.find((d) => d.id === req.params.documentId);
    if (!doctor || !docRecord) {
      res.status(404).json({ error: 'Document or clinician record not found.' });
      return;
    }

    const { patient, error } = resolveAuthorizedPatient(store, user, docRecord.patientId);
    if (error || !patient) {
      res.status(403).json({ error: error || 'Patient is not assigned to you.' });
      return;
    }

    const {
      decision,
      approvedInstructions,
      changesMade,
      clinicianNotes,
      precautions,
      exercises,
      medicines,
      correctedOcrText,
    } = req.body as {
      decision: 'approved' | 'edited' | 'rejected';
      approvedInstructions: string;
      changesMade?: string;
      clinicianNotes?: string;
      precautions?: string;
      exercises?: Array<{
        title: string;
        exerciseType: FingerExerciseType;
        targetReps: number;
        sets: number;
        frequency: string;
        durationMinutes: number;
        instructions: string;
        precautions: string;
      }>;
      medicines?: Array<{
        medicineName: string;
        dosage: string;
        timing: string;
        frequency: string;
        notes?: string;
      }>;
      correctedOcrText?: string;
    };

    if (!['approved', 'edited', 'rejected'].includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }

    const extracted = store.extractedInstructions.find((e) => e.documentId === docRecord.id);
    if (extracted && correctedOcrText) {
      extracted.rawOcrText = correctedOcrText;
    }

    docRecord.status = decision === 'rejected' ? 'rejected' : 'verified';
    const nowIso = new Date().toISOString();

    const approval: DoctorApproval = {
      id: makeId('apr'),
      documentId: docRecord.id,
      instructionId: extracted?.id || '',
      patientId: patient.id,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      decision,
      approvedInstructions: approvedInstructions || extracted?.doctorInstructions || '',
      changesMade: changesMade || (decision === 'approved' ? 'Approved without edits' : 'Clinician edits applied'),
      clinicianNotes: clinicianNotes || '',
      precautions: precautions || extracted?.precautions || '',
      approvedAt: nowIso,
      revisionHistory: [
        {
          timestamp: nowIso,
          actor: doctor.fullName,
          action: decision === 'rejected' ? 'Rejected extraction' : decision === 'edited' ? 'Edited & approved plan' : 'Approved plan',
          note: changesMade || clinicianNotes || 'Clinician verification completed.',
        },
      ],
    };
    store.doctorApprovals.unshift(approval);

    if (decision !== 'rejected') {
      if (Array.isArray(exercises)) {
        for (const ex of exercises) {
          const newPlan: ExercisePlan = {
            id: makeId('plan'),
            patientId: patient.id,
            doctorId: doctor.id,
            sourceDocumentId: docRecord.id,
            title: ex.title,
            exerciseType: ex.exerciseType || 'finger_open_close',
            targetReps: Number(ex.targetReps) > 0 ? Number(ex.targetReps) : 5,
            sets: Number(ex.sets) > 0 ? Number(ex.sets) : 1,
            frequency: ex.frequency || 'Twice daily',
            durationMinutes: Number(ex.durationMinutes) > 0 ? Number(ex.durationMinutes) : 3,
            instructions: ex.instructions || approvedInstructions,
            precautions: ex.precautions || precautions || 'Move within pain-free range.',
            status: 'active',
            verifiedByDoctorName: doctor.fullName,
            approvedAt: nowIso,
          };
          store.exercisePlans.unshift(newPlan);
        }
      }

      if (Array.isArray(medicines)) {
        const today = new Date().toISOString().slice(0, 10);
        for (const med of medicines as Array<{
          medicineName: string;
          dosage: string;
          numberOfTablets?: string;
          timing: string;
          frequency: string;
          startDate?: string;
          endDate?: string;
          foodInstruction?: FoodInstructionType;
          relatedMeal?: string;
          specialInstructions?: string;
          notes?: string;
        }>) {
          if (!med.medicineName?.trim()) continue;
          const schedId = makeId('med');
          const allowedFood: FoodInstructionType[] = [
            'before_food',
            'after_food',
            'with_food',
            'independent',
            'awaiting_doctor',
          ];
          const safeFood: FoodInstructionType =
            med.foodInstruction && allowedFood.includes(med.foodInstruction)
              ? med.foodInstruction
              : 'independent';
          const sched: MedicineSchedule = {
            id: schedId,
            patientId: patient.id,
            doctorId: doctor.id,
            verifiedByDoctorName: doctor.fullName,
            medicineName: med.medicineName.trim(),
            dosage: med.dosage?.trim() || 'As prescribed',
            numberOfTablets: med.numberOfTablets?.trim() || '',
            timing: med.timing?.trim() || '09:00 AM',
            frequency: med.frequency?.trim() || 'Once daily',
            startDate: med.startDate?.trim() || today,
            endDate: med.endDate?.trim() || '',
            foodInstruction: safeFood,
            relatedMeal: med.relatedMeal?.trim() || '',
            specialInstructions: med.specialInstructions?.trim() || '',
            notes: med.notes || med.specialInstructions || '',
            verified: true,
            approvalStatus: 'approved',
            isDemoPlaceholder: false,
            createdAt: nowIso,
          };
          store.medicineSchedules.unshift(sched);
          store.medicineConfirmations.unshift({
            id: makeId('mcf'),
            scheduleId: schedId,
            patientId: patient.id,
            medicineName: sched.medicineName,
            dosage: sched.dosage,
            numberOfTablets: sched.numberOfTablets,
            foodInstruction: sched.foodInstruction,
            relatedMeal: sched.relatedMeal,
            specialInstructions: sched.specialInstructions,
            reminderDate: today,
            scheduledTime: sched.timing,
            status: 'pending',
          });
        }
      }
    }

    store.notifications.unshift({
      id: makeId('not'),
      userId: patient.userId,
      type: 'approval',
      title: decision === 'rejected' ? 'Document Review Update' : 'Clinician Approved Your Recovery Plan',
      message:
        decision === 'rejected'
          ? `${doctor.fullName} requested a clearer upload for "${docRecord.title}".`
          : `${doctor.fullName} verified "${docRecord.title}" and activated your instructions.`,
      read: false,
      createdAt: nowIso,
      linkPage: decision === 'rejected' ? 'medical-records' : 'exercise-plan',
    });

    saveStore(store);
    res.json({ approval, document: docRecord });
  });

  // Doctor directly adds a verified exercise plan
  app.post('/api/doctor/plans', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only clinicians can create approved exercise plans.' });
      return;
    }
    const store = loadStore();
    const doctor = store.doctorProfiles.find((d) => d.userId === user.id);
    const { patientId, title, exerciseType, targetReps, sets, frequency, durationMinutes, instructions, precautions } =
      req.body as {
        patientId: string;
        title: string;
        exerciseType: FingerExerciseType;
        targetReps: number;
        sets: number;
        frequency: string;
        durationMinutes: number;
        instructions: string;
        precautions: string;
      };
    const { patient, error } = resolveAuthorizedPatient(store, user, patientId);
    if (error || !patient || !doctor) {
      res.status(403).json({ error: error || 'Unauthorized.' });
      return;
    }

    const plan: ExercisePlan = {
      id: makeId('plan'),
      patientId: patient.id,
      doctorId: doctor.id,
      title: title.trim(),
      exerciseType,
      targetReps: Number(targetReps) || 5,
      sets: Number(sets) || 1,
      frequency: frequency || 'Daily',
      durationMinutes: Number(durationMinutes) || 3,
      instructions: instructions || '',
      precautions: precautions || 'Stop if pain occurs.',
      status: 'active',
      verifiedByDoctorName: doctor.fullName,
      approvedAt: new Date().toISOString(),
    };
    store.exercisePlans.unshift(plan);
    saveStore(store);
    res.status(201).json({ plan });
  });

  // Doctor directly adds a verified medicine schedule
  app.post('/api/doctor/medicines', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only clinicians can prescribe or verify medicine schedules.' });
      return;
    }
    const store = loadStore();
    const doctor = store.doctorProfiles.find((d) => d.userId === user.id);
    const {
      patientId,
      medicineName,
      dosage,
      numberOfTablets,
      timing,
      frequency,
      startDate,
      endDate,
      foodInstruction,
      relatedMeal,
      specialInstructions,
      notes,
      localDate,
    } = req.body as {
      patientId: string;
      medicineName: string;
      dosage: string;
      numberOfTablets?: string;
      timing: string;
      frequency: string;
      startDate?: string;
      endDate?: string;
      foodInstruction?: FoodInstructionType;
      relatedMeal?: string;
      specialInstructions?: string;
      notes?: string;
      localDate?: string;
    };
    const { patient, error } = resolveAuthorizedPatient(store, user, patientId);
    if (error || !patient || !doctor) {
      res.status(403).json({ error: error || 'Unauthorized.' });
      return;
    }
    if (!medicineName?.trim() || !dosage?.trim() || !timing?.trim()) {
      res.status(400).json({ error: 'Medicine name, dosage, and reminder time are required.' });
      return;
    }
    const normalizedTiming = normalizeScheduleTime(timing);
    if (!normalizedTiming) {
      res.status(400).json({ error: 'Reminder time must be a valid time (e.g., 8:30 AM or 08:30).' });
      return;
    }

    const allowedFood: FoodInstructionType[] = [
      'before_food',
      'after_food',
      'with_food',
      'independent',
    ];
    const safeFood: FoodInstructionType =
      foodInstruction && allowedFood.includes(foodInstruction) ? foodInstruction : 'independent';

    const today =
      typeof localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
        ? localDate
        : new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const schedId = makeId('med');
    const schedule: MedicineSchedule = {
      id: schedId,
      patientId: patient.id,
      doctorId: doctor.id,
      verifiedByDoctorName: doctor.fullName,
      medicineName: medicineName.trim(),
      dosage: dosage.trim(),
      numberOfTablets: numberOfTablets?.trim() || '',
      timing: normalizedTiming,
      frequency: frequency?.trim() || 'Once daily',
      startDate: startDate?.trim() || today,
      endDate: endDate?.trim() || '',
      foodInstruction: safeFood,
      relatedMeal: relatedMeal?.trim() || '',
      specialInstructions: specialInstructions?.trim() || notes?.trim() || '',
      notes: notes?.trim() || specialInstructions?.trim() || '',
      verified: true,
      approvalStatus: 'approved',
      isDemoPlaceholder: false,
      createdAt: nowIso,
    };

    store.medicineSchedules.unshift(schedule);
    ensureDailyConfirmationsForPatient(store, patient.id, today);
    store.notifications.unshift({
      id: makeId('not'),
      userId: patient.userId,
      type: 'medicine',
      title: 'Doctor Approved New Medicine Reminder',
      message: `${doctor.fullName} approved "${schedule.medicineName}" (${schedule.dosage}) at ${schedule.timing}.`,
      read: false,
      createdAt: nowIso,
      linkPage: 'medicine-reminders',
    });
    saveStore(store);
    const confirmation = store.medicineConfirmations.find(
      (c) => c.scheduleId === schedId && c.reminderDate === today
    );
    res.status(201).json({ schedule, confirmation });
  });

  // Doctor edits and approves/activates an existing or pending medicine schedule
  app.put('/api/doctor/medicines/:scheduleId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only clinicians can edit or approve medicine schedules.' });
      return;
    }
    const store = loadStore();
    const doctor = store.doctorProfiles.find((d) => d.userId === user.id);
    const sched = store.medicineSchedules.find((m) => m.id === req.params.scheduleId);
    if (!sched) {
      res.status(404).json({ error: 'Medicine schedule not found.' });
      return;
    }
    const { patient, error } = resolveAuthorizedPatient(store, user, sched.patientId);
    if (error || !patient || !doctor) {
      res.status(403).json({ error: error || 'Unauthorized.' });
      return;
    }

    const {
      medicineName,
      dosage,
      numberOfTablets,
      timing,
      frequency,
      startDate,
      endDate,
      foodInstruction,
      relatedMeal,
      specialInstructions,
      notes,
      approvalStatus,
      localDate,
    } = req.body as {
      medicineName?: string;
      dosage?: string;
      numberOfTablets?: string;
      timing?: string;
      frequency?: string;
      startDate?: string;
      endDate?: string;
      foodInstruction?: FoodInstructionType;
      relatedMeal?: string;
      specialInstructions?: string;
      notes?: string;
      approvalStatus?: 'approved' | 'rejected';
      localDate?: string;
    };

    if (approvalStatus === 'rejected') {
      sched.verified = false;
      sched.approvalStatus = 'rejected';
      saveStore(store);
      res.json({ schedule: sched });
      return;
    }

    if (!medicineName?.trim() || !dosage?.trim() || !timing?.trim()) {
      res.status(400).json({ error: 'Medicine name, dosage, and reminder time are required for approval.' });
      return;
    }
    const normalizedTiming = normalizeScheduleTime(timing);
    if (!normalizedTiming) {
      res.status(400).json({ error: 'Reminder time must be a valid time (e.g., 8:30 AM or 08:30).' });
      return;
    }

    const allowedFood: FoodInstructionType[] = [
      'before_food',
      'after_food',
      'with_food',
      'independent',
    ];
    const today =
      typeof localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
        ? localDate
        : new Date().toISOString().slice(0, 10);

    sched.medicineName = medicineName.trim();
    sched.dosage = dosage.trim();
    sched.numberOfTablets = numberOfTablets?.trim() || '';
    sched.timing = normalizedTiming;
    sched.frequency = frequency?.trim() || 'Once daily';
    sched.startDate = startDate?.trim() || today;
    sched.endDate = endDate?.trim() || '';
    sched.foodInstruction =
      foodInstruction && allowedFood.includes(foodInstruction) ? foodInstruction : 'independent';
    sched.relatedMeal = relatedMeal?.trim() || '';
    sched.specialInstructions = specialInstructions?.trim() || notes?.trim() || '';
    sched.notes = notes?.trim() || sched.specialInstructions;
    sched.verifiedByDoctorName = doctor.fullName;
    sched.doctorId = doctor.id;
    sched.verified = true;
    sched.approvalStatus = 'approved';
    sched.isDemoPlaceholder = false;

    // Update pending confirmation for today if already created, or generate today's
    for (const conf of store.medicineConfirmations) {
      if (conf.scheduleId === sched.id && conf.reminderDate === today && conf.status === 'pending') {
        conf.medicineName = sched.medicineName;
        conf.dosage = sched.dosage;
        conf.numberOfTablets = sched.numberOfTablets;
        conf.foodInstruction = sched.foodInstruction;
        conf.relatedMeal = sched.relatedMeal;
        conf.specialInstructions = sched.specialInstructions;
        conf.scheduledTime = sched.timing;
      }
    }
    ensureDailyConfirmationsForPatient(store, patient.id, today);

    store.notifications.unshift({
      id: makeId('not'),
      userId: patient.userId,
      type: 'medicine',
      title: 'Medicine Schedule Approved',
      message: `${doctor.fullName} approved "${sched.medicineName}" (${sched.dosage}) at ${sched.timing}.`,
      read: false,
      createdAt: new Date().toISOString(),
      linkPage: 'medicine-reminders',
    });

    saveStore(store);
    res.json({ schedule: sched });
  });

  // Doctor deletes a medicine schedule
  app.delete('/api/doctor/medicines/:scheduleId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only clinicians can delete medicine schedules.' });
      return;
    }
    const store = loadStore();
    const sched = store.medicineSchedules.find((m) => m.id === req.params.scheduleId);
    if (!sched) {
      res.status(404).json({ error: 'Medicine schedule not found.' });
      return;
    }
    const { error } = resolveAuthorizedPatient(store, user, sched.patientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }
    store.medicineSchedules = store.medicineSchedules.filter((m) => m.id !== sched.id);
    store.medicineConfirmations = store.medicineConfirmations.filter((c) => c.scheduleId !== sched.id);
    saveStore(store);
    res.json({ deleted: true });
  });

  // AI Medical Instruction Simplifier (English + Tamil)
  app.post('/api/ai/simplify-instruction', requireAuth, async (req: AuthedRequest, res) => {
    const { planId } = req.body as { planId?: string };
    const store = loadStore();
    const plan = store.exercisePlans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Verified exercise plan not found.' });
      return;
    }
    const { error } = resolveAuthorizedPatient(store, req.authUser!, plan.patientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }

    try {
      const simplified = await simplifyVerifiedInstructionWithGemini({
        title: plan.title,
        verifiedInstruction: `${plan.instructions} Target: ${plan.targetReps} repetitions, ${plan.frequency}.`,
        precautions: plan.precautions,
      });
      plan.simplifiedEn = simplified.english;
      plan.simplifiedTa = simplified.tamil;
      saveStore(store);
      res.json(simplified);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to simplify instruction via Gemini API.';
      res.status(502).json({ error: msg });
    }
  });

  // Save Real-Time Camera Exercise Session
  app.post('/api/exercise-sessions', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can log exercise sessions.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }
    const body = req.body as Omit<ExerciseSession, 'id' | 'patientId' | 'createdAt'>;
    const allowedSessionStatuses: ExerciseSession['status'][] = [
      'completed',
      'paused_pain',
      'incomplete',
      'skipped',
    ];
    const safeSessionStatus: ExerciseSession['status'] = allowedSessionStatuses.includes(body.status)
      ? body.status
      : 'completed';

    const session: ExerciseSession = {
      id: makeId('ses'),
      patientId: patient.id,
      planId: body.planId || '',
      exerciseType: body.exerciseType,
      exerciseName: body.exerciseName,
      startedAt: body.startedAt || new Date().toISOString(),
      endedAt: body.endedAt || new Date().toISOString(),
      durationSeconds: Number(body.durationSeconds) || 0,
      targetReps: Number(body.targetReps) || 5,
      completedReps: Number(body.completedReps) || 0,
      validCycles: Number(body.validCycles) || 0,
      accuracySummary: body.accuracySummary || '',
      status: safeSessionStatus,
      feedbackLog: Array.isArray(body.feedbackLog) ? body.feedbackLog.slice(-15) : [],
      handSide: body.handSide || 'Right',
      avgSpreadRatio: body.avgSpreadRatio,
      avgFlexionAngle: body.avgFlexionAngle,
      createdAt: new Date().toISOString(),
    };

    store.exerciseSessions.unshift(session);
    if (session.planId && (session.status === 'completed' || session.status === 'skipped')) {
      const matchedPlan = store.exercisePlans.find((p) => p.id === session.planId);
      if (matchedPlan) {
        matchedPlan.snoozedUntil = undefined;
      }
    }
    if (session.status === 'paused_pain') {
      const docProfile = store.doctorProfiles.find((d) => d.id === patient.assignedDoctorId);
      if (docProfile) {
        store.notifications.unshift({
          id: makeId('not'),
          userId: docProfile.userId,
          type: 'pain_alert',
          title: 'Exercise Paused Due to Pain Report',
          message: `${patient.fullName} paused "${session.exerciseName}" due to pain.`,
          read: false,
          createdAt: new Date().toISOString(),
          linkPage: 'doctor-dashboard',
        });
      }
    }
    saveStore(store);
    res.status(201).json({ session });
  });

  // Snooze Exercise Reminder ("Remind me later") without duplicating records
  app.post('/api/exercise-plans/:planId/snooze', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can reschedule exercise reminders.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const plan = store.exercisePlans.find(
      (p) => p.id === req.params.planId && p.patientId === patient?.id
    );
    if (!plan) {
      res.status(404).json({ error: 'Exercise plan not found.' });
      return;
    }
    const localDate =
      typeof (req.body as { localDate?: string }).localDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test((req.body as { localDate?: string }).localDate!)
        ? (req.body as { localDate: string }).localDate
        : new Date().toISOString().slice(0, 10);

    const alreadyCompletedToday = store.exerciseSessions.some((s) => {
      if (s.patientId !== patient?.id || s.status !== 'completed') return false;
      const d = new Date(s.endedAt || s.createdAt);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const localKey = `${y}-${m}-${day}`;
      const utcKey = d.toISOString().slice(0, 10);
      const matchesPlan = s.planId
        ? s.planId === plan.id
        : s.exerciseType === plan.exerciseType &&
          s.exerciseName.toLowerCase() === plan.title.toLowerCase();
      return matchesPlan && (localKey === localDate || utcKey === localDate);
    });
    if (alreadyCompletedToday) {
      res.status(400).json({ error: 'Completed exercise cannot be rescheduled.' });
      return;
    }

    const rawMins = Number((req.body as { minutes?: number }).minutes);
    const mins = Number.isFinite(rawMins) ? Math.min(120, Math.max(1, Math.round(rawMins))) : 10;
    plan.snoozedUntil = new Date(Date.now() + mins * 60000).toISOString();
    saveStore(store);
    res.json({ plan });
  });

  // Confirm Medicine Taken / Missed / Skipped
  app.post('/api/medicines/:confirmationId/confirm', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can confirm medication doses.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const conf = store.medicineConfirmations.find(
      (c) => c.id === req.params.confirmationId && c.patientId === patient?.id
    );
    if (!conf) {
      res.status(404).json({ error: 'Medication confirmation entry not found.' });
      return;
    }
    const { status, reason } = req.body as { status: 'taken' | 'missed' | 'skipped'; reason?: string };
    if (!['taken', 'missed', 'skipped'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    if (conf.status === 'taken' && status === 'missed') {
      res.status(400).json({ error: 'Completed medication cannot be marked as missed.' });
      return;
    }
    conf.status = status;
    conf.confirmedAt = new Date().toISOString();
    conf.snoozedUntil = undefined;
    conf.reason = reason?.trim() || '';
    saveStore(store);
    res.json({ confirmation: conf });
  });

  // Snooze Medicine Reminder ("Remind me later")
  app.post('/api/medicines/:confirmationId/snooze', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can snooze medication reminders.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const conf = store.medicineConfirmations.find(
      (c) => c.id === req.params.confirmationId && c.patientId === patient?.id
    );
    if (!conf) {
      res.status(404).json({ error: 'Medication confirmation entry not found.' });
      return;
    }
    if (conf.status === 'taken') {
      res.status(400).json({ error: 'Completed medication cannot be rescheduled.' });
      return;
    }
    const rawMins = Number((req.body as { minutes?: number }).minutes);
    const mins = Number.isFinite(rawMins) ? Math.min(120, Math.max(1, Math.round(rawMins))) : 10;
    conf.status = 'pending';
    conf.confirmedAt = undefined;
    conf.reason = undefined;
    conf.snoozedUntil = new Date(Date.now() + mins * 60000).toISOString();
    saveStore(store);
    res.json({ confirmation: conf });
  });

  // Daily Food Schedule CRUD (Patient or assigned Doctor)
  app.post('/api/food-schedule', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient' && user.role !== 'doctor') {
      res.status(403).json({ error: 'Unauthorized to manage food schedule.' });
      return;
    }
    const store = loadStore();
    const { patientId, mealName, scheduledTime, reminderMessage, localDate } = req.body as {
      patientId?: string;
      mealName?: string;
      scheduledTime?: string;
      reminderMessage?: string;
      localDate?: string;
    };
    const { patient, error } = resolveAuthorizedPatient(store, user, patientId);
    if (error || !patient) {
      res.status(403).json({ error: error || 'Unauthorized.' });
      return;
    }
    if (!mealName?.trim() || !scheduledTime?.trim()) {
      res.status(400).json({ error: 'Meal name and scheduled time are required.' });
      return;
    }
    const normalizedTime = normalizeScheduleTime(scheduledTime);
    if (!normalizedTime) {
      res.status(400).json({ error: 'Scheduled time must be a valid time (e.g., 8:00 AM or 08:00).' });
      return;
    }

    const today =
      typeof localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
        ? localDate
        : new Date().toISOString().slice(0, 10);

    const item: FoodScheduleItem = {
      id: makeId('food'),
      patientId: patient.id,
      mealName: mealName.trim(),
      scheduledTime: normalizedTime,
      reminderMessage: reminderMessage?.trim() || `Time for ${mealName.trim().toLowerCase()}`,
      active: true,
      isDemoDefault: false,
      createdAt: new Date().toISOString(),
    };
    store.foodSchedules.push(item);
    ensureDailyConfirmationsForPatient(store, patient.id, today);
    saveStore(store);
    res.status(201).json({ foodItem: item });
  });

  app.put('/api/food-schedule/:foodId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient' && user.role !== 'doctor') {
      res.status(403).json({ error: 'Unauthorized to edit food schedule.' });
      return;
    }
    const store = loadStore();
    const item = store.foodSchedules.find((f) => f.id === req.params.foodId);
    if (!item) {
      res.status(404).json({ error: 'Food schedule item not found.' });
      return;
    }
    const { patient, error } = resolveAuthorizedPatient(store, user, item.patientId);
    if (error || !patient) {
      res.status(403).json({ error: error || 'Unauthorized.' });
      return;
    }

    const { mealName, scheduledTime, reminderMessage, active, localDate } = req.body as {
      mealName?: string;
      scheduledTime?: string;
      reminderMessage?: string;
      active?: boolean;
      localDate?: string;
    };
    if (mealName !== undefined) {
      if (!mealName.trim()) {
        res.status(400).json({ error: 'Meal name cannot be empty.' });
        return;
      }
      item.mealName = mealName.trim();
    }
    if (scheduledTime !== undefined) {
      if (!scheduledTime.trim()) {
        res.status(400).json({ error: 'Scheduled time cannot be empty.' });
        return;
      }
      const normalizedTime = normalizeScheduleTime(scheduledTime);
      if (!normalizedTime) {
        res.status(400).json({ error: 'Scheduled time must be a valid time (e.g., 8:00 AM or 08:00).' });
        return;
      }
      item.scheduledTime = normalizedTime;
    }
    if (reminderMessage !== undefined) {
      item.reminderMessage = reminderMessage.trim() || item.reminderMessage;
    }
    if (typeof active === 'boolean') {
      item.active = active;
    }
    item.isDemoDefault = false;
    item.updatedAt = new Date().toISOString();

    const today =
      typeof localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(localDate)
        ? localDate
        : new Date().toISOString().slice(0, 10);

    for (const conf of store.foodConfirmations) {
      if (conf.foodScheduleId === item.id && conf.reminderDate === today && conf.status === 'pending') {
        conf.mealName = item.mealName;
        conf.scheduledTime = item.scheduledTime;
        conf.reminderMessage = item.reminderMessage;
      }
    }
    saveStore(store);
    res.json({ foodItem: item });
  });

  app.delete('/api/food-schedule/:foodId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient' && user.role !== 'doctor') {
      res.status(403).json({ error: 'Unauthorized to delete food schedule item.' });
      return;
    }
    const store = loadStore();
    const item = store.foodSchedules.find((f) => f.id === req.params.foodId);
    if (!item) {
      res.status(404).json({ error: 'Food schedule item not found.' });
      return;
    }
    const { error } = resolveAuthorizedPatient(store, user, item.patientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }
    store.foodSchedules = store.foodSchedules.filter((f) => f.id !== item.id);
    store.foodConfirmations = store.foodConfirmations.filter(
      (c) => !(c.foodScheduleId === item.id && c.status === 'pending')
    );
    saveStore(store);
    res.json({ deleted: true });
  });

  app.post('/api/food-schedule/reset-demo', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can reset their food schedule.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }
    const today =
      typeof (req.body as { localDate?: string }).localDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test((req.body as { localDate?: string }).localDate!)
        ? (req.body as { localDate: string }).localDate
        : new Date().toISOString().slice(0, 10);

    const removedIds = new Set(
      store.foodSchedules.filter((f) => f.patientId === patient.id).map((f) => f.id)
    );
    store.foodSchedules = store.foodSchedules.filter((f) => f.patientId !== patient.id);
    store.foodConfirmations = store.foodConfirmations.filter(
      (c) => !(removedIds.has(c.foodScheduleId) && c.reminderDate === today && c.status === 'pending')
    );
    store.foodSchedules.push(...buildDefaultDemoFoodSchedules(patient.id));
    ensureDailyConfirmationsForPatient(store, patient.id, today);
    saveStore(store);
    res.json({ reset: true });
  });

  // Confirm Food Reminder Completed / Missed / Skipped
  app.post('/api/food-reminders/:confirmationId/confirm', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can confirm food reminders.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const conf = store.foodConfirmations.find(
      (c) => c.id === req.params.confirmationId && c.patientId === patient?.id
    );
    if (!conf) {
      res.status(404).json({ error: 'Food reminder confirmation entry not found.' });
      return;
    }
    const { status, reason } = req.body as {
      status: 'completed' | 'missed' | 'skipped';
      reason?: string;
    };
    if (!['completed', 'missed', 'skipped'].includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    if (conf.status === 'completed' && status === 'missed') {
      res.status(400).json({ error: 'Completed food reminder cannot be marked as missed.' });
      return;
    }
    conf.status = status;
    conf.confirmedAt = new Date().toISOString();
    conf.snoozedUntil = undefined;
    conf.reason = reason?.trim() || '';
    saveStore(store);
    res.json({ confirmation: conf });
  });

  // Snooze Food Reminder ("Remind me later")
  app.post('/api/food-reminders/:confirmationId/snooze', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can snooze food reminders.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const conf = store.foodConfirmations.find(
      (c) => c.id === req.params.confirmationId && c.patientId === patient?.id
    );
    if (!conf) {
      res.status(404).json({ error: 'Food reminder confirmation entry not found.' });
      return;
    }
    if (conf.status === 'completed') {
      res.status(400).json({ error: 'Completed food reminder cannot be rescheduled.' });
      return;
    }
    const rawMins = Number((req.body as { minutes?: number }).minutes);
    const mins = Number.isFinite(rawMins) ? Math.min(120, Math.max(1, Math.round(rawMins))) : 10;
    conf.status = 'pending';
    conf.confirmedAt = undefined;
    conf.reason = undefined;
    conf.snoozedUntil = new Date(Date.now() + mins * 60000).toISOString();
    saveStore(store);
    res.json({ confirmation: conf });
  });

  // Pain & Symptom Reporting
  app.post('/api/pain-reports', requireAuth, upload.single('image'), (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can submit pain reports.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }

    const painLevel = Number(req.body.painLevel);
    if (Number.isNaN(painLevel) || painLevel < 0 || painLevel > 10) {
      res.status(400).json({ error: 'Pain level must be between 0 and 10.' });
      return;
    }
    const swelling = req.body.swelling === true || req.body.swelling === 'true';
    const discomfort = req.body.discomfort === true || req.body.discomfort === 'true';
    const fatigue = req.body.fatigue === true || req.body.fatigue === 'true';
    const difficultyPerforming =
      req.body.difficultyPerforming === true || req.body.difficultyPerforming === 'true';

    const previousLatest = store.painReports.find((r) => r.patientId === patient.id);
    const safetyAlertTriggered =
      painLevel >= 6 || swelling || (previousLatest ? painLevel - previousLatest.painLevel >= 2 : false);

    const report: PainReport = {
      id: makeId('pain'),
      patientId: patient.id,
      painLevel,
      location: String(req.body.location || 'Hand / Finger joints'),
      timingContext:
        req.body.timingContext === 'before_exercise' || req.body.timingContext === 'after_exercise'
          ? req.body.timingContext
          : 'resting',
      swelling,
      discomfort,
      fatigue,
      difficultyPerforming,
      imageUrl: req.file ? `/api/pain-reports/image/${req.file.filename}` : undefined,
      comments: String(req.body.comments || ''),
      safetyAlertTriggered,
      createdAt: new Date().toISOString(),
    };

    store.painReports.unshift(report);

    if (safetyAlertTriggered) {
      const docProfile = store.doctorProfiles.find((d) => d.id === patient.assignedDoctorId);
      if (docProfile) {
        store.notifications.unshift({
          id: makeId('not'),
          userId: docProfile.userId,
          type: 'pain_alert',
          title: 'Elevated Patient Pain Alert',
          message: `${patient.fullName} reported pain ${painLevel}/10${swelling ? ' with swelling' : ''}. Exercises should be paused pending review.`,
          read: false,
          createdAt: new Date().toISOString(),
          linkPage: 'doctor-dashboard',
        });
      }
      const cgGrants = store.caregiverAccess.filter((g) => g.patientId === patient.id && g.status === 'active');
      for (const g of cgGrants) {
        if (g.caregiverUserId) {
          store.notifications.unshift({
            id: makeId('not'),
            userId: g.caregiverUserId,
            type: 'pain_alert',
            title: 'Caregiver Pain Alert',
            message: `${patient.fullName} logged pain level ${painLevel}/10. Rest and clinician contact advised.`,
            read: false,
            createdAt: new Date().toISOString(),
            linkPage: 'caregiver-dashboard',
          });
        }
      }
    }

    saveStore(store);
    res.status(201).json({ report });
  });

  app.get('/api/pain-reports/image/:filename', requireAuth, (req: AuthedRequest, res) => {
    const filePath = safeUploadPath(req.params.filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.sendFile(filePath);
  });

  // Recovery Gap Detector Log
  app.post('/api/gap-logs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can log missed session reasons.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }

    const { missedItemType, missedItemTitle, missedDate, reason, note } = req.body as {
      missedItemType: 'exercise' | 'medicine';
      missedItemTitle: string;
      missedDate: string;
      reason: GapLog['reason'];
      note?: string;
    };

    const suggestionMap: Record<GapLog['reason'], string> = {
      Forgot: '08:30 AM (Morning anchor after breakfast)',
      Busy: '07:45 PM (Evening wind-down window)',
      Pain: 'Pause activity and schedule clinician review',
      Tired: '10:30 AM (Mid-morning energy window)',
      'Technical issue': '06:00 PM (Well-lit desk setup check)',
      Other: '09:00 AM (Flexible morning reminder)',
    };

    const log: GapLog = {
      id: makeId('gap'),
      patientId: patient.id,
      missedItemType: missedItemType || 'exercise',
      missedItemTitle: missedItemTitle || 'Scheduled Rehabilitation Session',
      missedDate: missedDate || new Date().toISOString().slice(0, 10),
      reason: reason || 'Forgot',
      note: note || '',
      suggestedReminderTime: suggestionMap[reason] || '09:00 AM',
      createdAt: new Date().toISOString(),
    };
    store.gapLogs.unshift(log);
    saveStore(store);
    res.status(201).json({ gapLog: log });
  });

  // Appointments
  app.post('/api/appointments', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'caregiver') {
      res.status(403).json({ error: 'Caregivers cannot schedule appointments.' });
      return;
    }
    const store = loadStore();
    const { patientId, title, scheduledDate, scheduledTime, locationOrType, prepSummaryNotes } = req.body as {
      patientId?: string;
      title: string;
      scheduledDate: string;
      scheduledTime: string;
      locationOrType: string;
      prepSummaryNotes?: string;
    };
    const { patient, error } = resolveAuthorizedPatient(store, user, patientId);
    if (error || !patient) {
      res.status(403).json({ error: error || 'Patient not found.' });
      return;
    }

    const appointment: Appointment = {
      id: makeId('apt'),
      patientId: patient.id,
      doctorId: patient.assignedDoctorId,
      doctorName: patient.assignedDoctorName,
      title: title?.trim() || 'Rehabilitation Follow-Up Review',
      scheduledDate,
      scheduledTime: scheduledTime || '10:00 AM',
      locationOrType: locationOrType || 'Tele-Rehab Video Consultation',
      status: 'upcoming',
      prepSummaryNotes: prepSummaryNotes || '',
      followUpReminders: [
        'Export latest Digital Recovery Passport PDF',
        'Review recent pain ratings and exercise completion logs',
      ],
      createdAt: new Date().toISOString(),
    };
    store.appointments.unshift(appointment);

    store.notifications.unshift({
      id: makeId('not'),
      userId: patient.userId,
      type: 'appointment',
      title: 'Follow-Up Appointment Scheduled',
      message: `${appointment.title} on ${appointment.scheduledDate} at ${appointment.scheduledTime}.`,
      read: false,
      createdAt: new Date().toISOString(),
      linkPage: 'appointments',
    });

    saveStore(store);
    res.status(201).json({ appointment });
  });

  app.patch('/api/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'caregiver') {
      res.status(403).json({ error: 'Caregivers cannot modify appointments.' });
      return;
    }
    const store = loadStore();
    const apt = store.appointments.find((a) => a.id === req.params.id);
    if (!apt) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    const { error } = resolveAuthorizedPatient(store, user, apt.patientId);
    if (error) {
      res.status(403).json({ error });
      return;
    }
    const { prepSummaryNotes, status } = req.body as {
      prepSummaryNotes?: string;
      status?: Appointment['status'];
    };
    if (typeof prepSummaryNotes === 'string') apt.prepSummaryNotes = prepSummaryNotes;
    if (status && ['upcoming', 'completed', 'cancelled'].includes(status)) apt.status = status;
    saveStore(store);
    res.json({ appointment: apt });
  });

  // Caregiver Access Management (Patient controlled)
  app.post('/api/caregiver-access', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can grant caregiver access.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }
    const { caregiverEmail, caregiverName, relationship, permissions } = req.body as {
      caregiverEmail: string;
      caregiverName: string;
      relationship: string;
      permissions: CaregiverAccess['permissions'];
    };
    if (!caregiverEmail?.trim() || !caregiverName?.trim()) {
      res.status(400).json({ error: 'Caregiver name and email are required.' });
      return;
    }
    const normalized = caregiverEmail.trim().toLowerCase();
    const matchedUser = store.users.find((u) => u.email.toLowerCase() === normalized && u.role === 'caregiver');

    const grant: CaregiverAccess = {
      id: makeId('cga'),
      patientId: patient.id,
      caregiverEmail: normalized,
      caregiverUserId: matchedUser?.id,
      caregiverName: caregiverName.trim(),
      relationship: relationship?.trim() || 'Family Caregiver',
      permissions: permissions || {
        viewExercises: true,
        viewMedicines: true,
        viewPain: true,
        viewAppointments: true,
        viewAnalytics: true,
      },
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    store.caregiverAccess.unshift(grant);
    saveStore(store);
    res.status(201).json({ caregiverAccess: grant });
  });

  app.patch('/api/caregiver-access/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can update caregiver permissions.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    const grant = store.caregiverAccess.find((g) => g.id === req.params.id && g.patientId === patient?.id);
    if (!grant) {
      res.status(404).json({ error: 'Caregiver access record not found.' });
      return;
    }
    const { status, permissions } = req.body as {
      status?: 'active' | 'revoked';
      permissions?: CaregiverAccess['permissions'];
    };
    if (status && ['active', 'revoked'].includes(status)) grant.status = status;
    if (permissions) grant.permissions = permissions;
    saveStore(store);
    res.json({ caregiverAccess: grant });
  });

  // Notifications
  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    for (const n of store.notifications) {
      if (n.userId === req.authUser!.id) {
        n.read = true;
      }
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // Digital Recovery Passport Authorized Sharing
  app.post('/api/passport/share', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'patient') {
      res.status(403).json({ error: 'Only patients can create passport share links.' });
      return;
    }
    const store = loadStore();
    const patient = store.patientProfiles.find((p) => p.userId === user.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient profile not found.' });
      return;
    }
    const { recipientLabel } = req.body as { recipientLabel?: string };
    const share: PassportShare = {
      id: makeId('shr'),
      patientId: patient.id,
      shareCode: crypto.randomBytes(4).toString('hex').toUpperCase(),
      recipientLabel: recipientLabel?.trim() || 'Consulting Specialist',
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    store.passportShares.unshift(share);
    saveStore(store);
    res.status(201).json({ share });
  });

  app.get('/api/public/passport/:shareCode', (req, res) => {
    const store = loadStore();
    const share = store.passportShares.find(
      (s) => s.shareCode === req.params.shareCode.toUpperCase() && new Date(s.expiresAt).getTime() > Date.now()
    );
    if (!share) {
      res.status(404).json({ error: 'Share code is invalid or expired.' });
      return;
    }
    const patient = store.patientProfiles.find((p) => p.id === share.patientId);
    if (!patient) {
      res.status(404).json({ error: 'Patient record not found.' });
      return;
    }
    res.json({
      share,
      patientSummary: {
        patientCode: patient.patientCode,
        fullName: patient.fullName,
        age: patient.age,
        medicalConditions: patient.medicalConditions,
        assignedDoctorName: patient.assignedDoctorName,
      },
      exercisePlans: store.exercisePlans.filter((p) => p.patientId === patient.id),
      exerciseSessions: store.exerciseSessions.filter((s) => s.patientId === patient.id),
      painReports: store.painReports.filter((r) => r.patientId === patient.id),
      doctorApprovals: store.doctorApprovals.filter((a) => a.patientId === patient.id),
    });
  });

  // Exercise Demonstration Video Streaming & Doctor Management
  app.get('/api/exercise-videos/:exerciseType/stream', requireAuth, (req: AuthedRequest, res) => {
    const rawType = String(req.params.exerciseType || '');
    if (!isValidExerciseType(rawType)) {
      res.status(400).json({ error: 'Invalid exercise type.' });
      return;
    }

    const store = loadStore();
    const rec = store.exerciseVideos?.[rawType];
    if (!rec || rec.unavailable || !rec.fileName) {
      res.status(404).json({ error: 'Exercise demonstration video is not available yet.' });
      return;
    }

    const filePath = safeUploadPath(rec.fileName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Exercise demonstration video is not available yet.' });
      return;
    }

    res.setHeader('Content-Type', rec.mimeType || 'video/mp4');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  app.post('/api/doctor/exercise-videos/:exerciseType', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only authorized clinicians can upload or replace exercise demonstration videos.' });
      return;
    }

    const rawType = String(req.params.exerciseType || '');
    if (!isValidExerciseType(rawType)) {
      res.status(400).json({ error: 'Invalid exercise type.' });
      return;
    }

    videoUpload.single('video')(req, res, (uploadErr: unknown) => {
      if (uploadErr) {
        const msg = uploadErr instanceof Error ? uploadErr.message : 'Invalid video upload.';
        res.status(400).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select an MP4 or WebM video file to upload.' });
        return;
      }

      const store = loadStore();
      if (!store.exerciseVideos) store.exerciseVideos = {};
      const previous = store.exerciseVideos[rawType];
      if (previous?.fileName && previous.fileName !== file.filename) {
        const oldPath = safeUploadPath(previous.fileName);
        if (oldPath && fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore unlink errors
          }
        }
      }

      const record: ExerciseVideoRecord = {
        exerciseType: rawType,
        fileName: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        uploadedBy: user.id,
        uploadedByName: user.fullName,
        uploadedAt: new Date().toISOString(),
        unavailable: false,
      };

      store.exerciseVideos[rawType] = record;
      saveStore(store);

      res.status(201).json({
        exerciseDemoVideos: buildExerciseDemoVideosPayload(store),
        updated: record,
      });
    });
  });

  app.delete('/api/doctor/exercise-videos/:exerciseType', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'doctor') {
      res.status(403).json({ error: 'Only authorized clinicians can manage exercise demonstration videos.' });
      return;
    }

    const rawType = String(req.params.exerciseType || '');
    if (!isValidExerciseType(rawType)) {
      res.status(400).json({ error: 'Invalid exercise type.' });
      return;
    }

    const mode = req.query.mode === 'restore' ? 'restore' : 'remove';
    const store = loadStore();
    if (!store.exerciseVideos) store.exerciseVideos = {};
    const existing = store.exerciseVideos[rawType];

    if (existing?.fileName) {
      const oldPath = safeUploadPath(existing.fileName);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore unlink errors
        }
      }
    }

    if (mode === 'restore') {
      delete store.exerciseVideos[rawType];
    } else {
      store.exerciseVideos[rawType] = {
        exerciseType: rawType,
        fileName: '',
        originalName: '',
        mimeType: '',
        fileSize: 0,
        uploadedBy: user.id,
        uploadedByName: user.fullName,
        uploadedAt: new Date().toISOString(),
        unavailable: true,
      };
    }

    saveStore(store);
    res.json({
      exerciseDemoVideos: buildExerciseDemoVideosPayload(store),
    });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`REHABMATE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start REHABMATE server:', err);
  process.exit(1);
});
