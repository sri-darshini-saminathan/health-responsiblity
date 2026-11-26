import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileCheck2,
  Pill,
  Plus,
  RotateCcw,
  Stethoscope,
  Trash2,
  Upload,
  Video,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, FingerExerciseType, FoodInstructionType, MedicineSchedule } from '../types/rehab';
import {
  formatFoodInstructionLabel,
  getLocalDateKey,
  getUnifiedStatusBadgeStyle,
  isMedicineScheduleApproved,
  resolveExerciseSessionActivityStatus,
} from '../utils/scheduleReminders';
import {
  DEFAULT_EXERCISE_DEMO_VIDEOS,
  EXERCISE_VISUAL_GUIDES,
} from '../utils/exerciseVisualGuides';
import { StepByStepExerciseGuideModal } from '../components/StepByStepExerciseGuideModal';
import { AuthorizedDocPreview } from './MedicalDocumentPages';

interface DoctorPagesProps {
  onNavigate: (page: AppPage) => void;
  selectedDocId: string | null;
  onSelectDocId: (id: string) => void;
}

export const DoctorDashboardPage: React.FC<DoctorPagesProps> = ({
  onNavigate,
  onSelectDocId,
}) => {
  const { workspace, selectedPatientId, setSelectedPatientId, apiFetch, refreshWorkspace } = useAuth();
  const patients = workspace?.assignedPatients || [];
  const currentPatient = workspace?.patientProfile;
  const docs = workspace?.medicalDocuments || [];
  const pendingDocs = docs.filter((d) => d.status === 'pending_doctor' || d.status === 'uploaded');
  const painReports = workspace?.painReports || [];
  const sessions = workspace?.exerciseSessions || [];
  const gapLogs = workspace?.gapLogs || [];

  const [showAddPlan, setShowAddPlan] = useState(false);
  const [newPlan, setNewPlan] = useState({
    title: 'Finger Open and Close',
    exerciseType: 'finger_open_close' as FingerExerciseType,
    targetReps: 5,
    sets: 1,
    frequency: 'Twice daily',
    durationMinutes: 3,
    instructions: 'Open palm smoothly and close gently within comfortable pain-free range.',
    precautions: 'Pause immediately if sharp pain or swelling occurs.',
  });

  const medicineSchedules = workspace?.medicineSchedules || [];

  const [showAddMed, setShowAddMed] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [newMed, setNewMed] = useState({
    medicineName: '',
    dosage: '',
    numberOfTablets: '1 tablet',
    timing: '8:00 AM',
    frequency: 'Once daily',
    startDate: getLocalDateKey(),
    endDate: '',
    foodInstruction: 'after_food' as FoodInstructionType,
    relatedMeal: 'Breakfast',
    specialInstructions: '',
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [medError, setMedError] = useState<string | null>(null);
  const [uploadingVideoType, setUploadingVideoType] = useState<FingerExerciseType | null>(null);
  const [videoManageError, setVideoManageError] = useState<string | null>(null);
  const [previewVideoType, setPreviewVideoType] = useState<FingerExerciseType | null>(null);

  const exerciseDemoVideos = workspace?.exerciseDemoVideos || DEFAULT_EXERCISE_DEMO_VIDEOS;

  const handleUploadDemoVideo = async (exType: FingerExerciseType, file: File | null) => {
    if (!file) return;
    setVideoManageError(null);
    const lower = file.name.toLowerCase();
    const validMime = file.type === 'video/mp4' || file.type === 'video/webm';
    const validExt = lower.endsWith('.mp4') || lower.endsWith('.webm');
    if (!validMime || !validExt) {
      setVideoManageError('Unsupported video format. Please upload an MP4 (.mp4) or WebM (.webm) file.');
      return;
    }

    setUploadingVideoType(exType);
    try {
      const formData = new FormData();
      formData.append('video', file);
      await apiFetch(`/api/doctor/exercise-videos/${exType}`, {
        method: 'POST',
        body: formData,
      });
      await refreshWorkspace();
      setStatusMessage(
        `Updated demonstration video for ${EXERCISE_VISUAL_GUIDES[exType].exerciseName}.`
      );
    } catch (err) {
      setVideoManageError(err instanceof Error ? err.message : 'Unable to upload video.');
    } finally {
      setUploadingVideoType(null);
    }
  };

  const handleVideoStateAction = async (
    exType: FingerExerciseType,
    mode: 'restore' | 'remove'
  ) => {
    setVideoManageError(null);
    setUploadingVideoType(exType);
    try {
      await apiFetch(`/api/doctor/exercise-videos/${exType}?mode=${mode}`, {
        method: 'DELETE',
      });
      await refreshWorkspace();
      setStatusMessage(
        mode === 'restore'
          ? `Restored default demonstration video for ${EXERCISE_VISUAL_GUIDES[exType].exerciseName}.`
          : `Removed demonstration video for ${EXERCISE_VISUAL_GUIDES[exType].exerciseName}.`
      );
    } catch (err) {
      setVideoManageError(err instanceof Error ? err.message : 'Unable to update video.');
    } finally {
      setUploadingVideoType(null);
    }
  };

  const handleAddVerifiedPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPatient) return;
    await apiFetch('/api/doctor/plans', {
      method: 'POST',
      body: JSON.stringify({ ...newPlan, patientId: currentPatient.id }),
    });
    await refreshWorkspace();
    setShowAddPlan(false);
    setStatusMessage('Doctor-approved exercise plan added to patient schedule.');
  };

  const resetMedForm = () => {
    setNewMed({
      medicineName: '',
      dosage: '',
      numberOfTablets: '1 tablet',
      timing: '8:00 AM',
      frequency: 'Once daily',
      startDate: getLocalDateKey(),
      endDate: '',
      foodInstruction: 'after_food',
      relatedMeal: 'Breakfast',
      specialInstructions: '',
    });
    setEditingMedId(null);
    setMedError(null);
  };

  const startEditMedicine = (med: MedicineSchedule) => {
    setEditingMedId(med.id);
    setShowAddMed(true);
    setMedError(null);
    setNewMed({
      medicineName: med.isDemoPlaceholder ? '' : med.medicineName,
      dosage: med.isDemoPlaceholder || med.dosage === 'Not specified' ? '' : med.dosage,
      numberOfTablets:
        med.numberOfTablets && med.numberOfTablets !== 'Not specified' ? med.numberOfTablets : '1 tablet',
      timing:
        med.timing === 'Awaiting doctor instructions' ? '8:00 AM' : med.timing,
      frequency:
        med.frequency === 'Awaiting doctor instructions' ? 'Once daily' : med.frequency,
      startDate: med.startDate || getLocalDateKey(),
      endDate: med.endDate || '',
      foodInstruction:
        med.foodInstruction && med.foodInstruction !== 'awaiting_doctor'
          ? med.foodInstruction
          : 'before_food',
      relatedMeal: med.relatedMeal || '',
      specialInstructions: med.isDemoPlaceholder ? '' : med.specialInstructions || med.notes || '',
    });
  };

  const handleAddVerifiedMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPatient) return;
    setMedError(null);
    try {
      if (editingMedId) {
        await apiFetch(`/api/doctor/medicines/${editingMedId}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...newMed,
            approvalStatus: 'approved',
            localDate: getLocalDateKey(),
          }),
        });
        setStatusMessage('Doctor-approved medicine schedule updated and activated.');
      } else {
        await apiFetch('/api/doctor/medicines', {
          method: 'POST',
          body: JSON.stringify({
            ...newMed,
            patientId: currentPatient.id,
            localDate: getLocalDateKey(),
          }),
        });
        setStatusMessage('Verified medicine reminder added and activated for patient.');
      }
      await refreshWorkspace();
      setShowAddMed(false);
      resetMedForm();
    } catch (err) {
      setMedError(err instanceof Error ? err.message : 'Unable to save medicine schedule.');
    }
  };

  const handleDeleteMedicine = async (scheduleId: string) => {
    await apiFetch(`/api/doctor/medicines/${scheduleId}`, { method: 'DELETE' });
    await refreshWorkspace();
    setStatusMessage('Medicine schedule removed.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={workspace?.doctorProfile?.avatarUrl || '/src/assets/images/avatar_doctor_demo_1795673790052.jpg'}
            alt={workspace?.doctorProfile?.fullName || 'Doctor'}
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover border border-slate-200"
          />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Clinician & Physiotherapist Portal</h1>
            <p className="text-xs text-slate-500">
              {workspace?.doctorProfile?.fullName} · {workspace?.doctorProfile?.specialty}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddPlan((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Exercise Plan
          </button>
          <button
            type="button"
            onClick={() => setShowAddMed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Verified Medicine
          </button>
          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Schedule Follow-Up
          </button>
        </div>
      </div>

      {/* Pending Verification Notification Banner */}
      {pendingDocs.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-amber-900">
                {pendingDocs.length} Medical Document(s) Pending Clinician Verification
              </div>
              <p className="text-xs text-amber-800">
                Review extracted exercises and medications before they become active for {currentPatient?.fullName}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectDocId(pendingDocs[0].id);
              onNavigate('doctor-verification');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg whitespace-nowrap shrink-0"
          >
            Review Pending Document
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {statusMessage}
        </div>
      )}

      {showAddPlan && (
        <form onSubmit={handleAddVerifiedPlan} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Create Approved Exercise Plan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Exercise Title</label>
              <input
                type="text"
                required
                value={newPlan.title}
                onChange={(e) => setNewPlan({ ...newPlan, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Camera Tracking Mode</label>
              <select
                value={newPlan.exerciseType}
                onChange={(e) =>
                  setNewPlan({ ...newPlan, exerciseType: e.target.value as FingerExerciseType })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="finger_open_close">Finger Open and Close</option>
                <option value="finger_spread_close">Finger Spreading and Closing</option>
                <option value="thumb_fingertip_touch">Thumb-to-Fingertip Touch</option>
                <option value="individual_finger_bend">Individual Finger Bending</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Repetitions</label>
              <input
                type="number"
                min={1}
                value={newPlan.targetReps}
                onChange={(e) => setNewPlan({ ...newPlan, targetReps: Number(e.target.value) || 5 })}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Instructions</label>
              <input
                type="text"
                value={newPlan.instructions}
                onChange={(e) => setNewPlan({ ...newPlan, instructions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Precautions</label>
              <input
                type="text"
                value={newPlan.precautions}
                onChange={(e) => setNewPlan({ ...newPlan, precautions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddPlan(false)} className="px-3 py-1.5 text-xs text-slate-600">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg">
              Approve & Activate Plan
            </button>
          </div>
        </form>
      )}

      {showAddMed && (
        <form onSubmit={handleAddVerifiedMedicine} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {editingMedId
                ? 'Approve & Edit Prescription Medicine Reminder'
                : 'Add Clinician-Verified Medicine Schedule'}
            </h2>
            <span className="text-[11px] text-teal-700 font-medium">
              Patient: {currentPatient?.fullName}
            </span>
          </div>
          {medError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{medError}</div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Medicine Name</label>
              <input
                type="text"
                required
                placeholder="From verified prescription"
                value={newMed.medicineName}
                onChange={(e) => setNewMed({ ...newMed, medicineName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dosage</label>
              <input
                type="text"
                required
                placeholder="e.g. 500 mg"
                value={newMed.dosage}
                onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Number of Tablets</label>
              <input
                type="text"
                placeholder="e.g. 1 tablet"
                value={newMed.numberOfTablets}
                onChange={(e) => setNewMed({ ...newMed, numberOfTablets: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reminder Time (AM/PM)</label>
              <input
                type="text"
                required
                placeholder="e.g. 2:00 PM"
                value={newMed.timing}
                onChange={(e) => setNewMed({ ...newMed, timing: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Frequency</label>
              <input
                type="text"
                required
                placeholder="e.g. Once daily"
                value={newMed.frequency}
                onChange={(e) => setNewMed({ ...newMed, frequency: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Food Instruction</label>
              <select
                value={newMed.foodInstruction}
                onChange={(e) =>
                  setNewMed({ ...newMed, foodInstruction: e.target.value as FoodInstructionType })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="before_food">Before food</option>
                <option value="after_food">After food</option>
                <option value="with_food">With food</option>
                <option value="independent">Independent of food</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Related Meal Timing</label>
              <select
                value={newMed.relatedMeal}
                onChange={(e) => setNewMed({ ...newMed, relatedMeal: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">None / General</option>
                <option value="Breakfast">Breakfast</option>
                <option value="Mid-morning snack">Mid-morning snack</option>
                <option value="Lunch">Lunch</option>
                <option value="Evening snack">Evening snack</option>
                <option value="Dinner">Dinner</option>
                <option value="Bedtime">Bedtime</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={newMed.startDate}
                  onChange={(e) => setNewMed({ ...newMed, startDate: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={newMed.endDate}
                  onChange={(e) => setNewMed({ ...newMed, endDate: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Special Instructions</label>
              <input
                type="text"
                placeholder="Doctor instructions (e.g. Take with full glass of water)"
                value={newMed.specialInstructions}
                onChange={(e) => setNewMed({ ...newMed, specialInstructions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddMed(false);
                resetMedForm();
              }}
              className="px-3 py-1.5 text-xs text-slate-600"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg">
              {editingMedId ? 'Approve & Activate Medicine' : 'Save & Activate Medicine'}
            </button>
          </div>
        </form>
      )}

      {/* Assigned Patients + Selected Patient Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-teal-600" />
            Assigned Patients ({patients.length})
          </h2>
          <div className="space-y-2">
            {patients.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => setSelectedPatientId(pt.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                  (selectedPatientId || currentPatient?.id) === pt.id
                    ? 'border-teal-500 bg-teal-50/60'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">{pt.fullName}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {pt.patientCode} · Age {pt.age}
                </div>
                <div className="text-xs text-slate-600 mt-1 line-clamp-2">{pt.medicalConditions}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {/* Patient Medical History & Documents */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Patient Documents & Verification History
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('recovery-passport')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Generate Recovery Summary
              </button>
            </div>

            {currentPatient && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">Conditions:</span>{' '}
                  <span className="font-medium text-slate-900">{currentPatient.medicalConditions || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Limitations:</span>{' '}
                  <span className="font-medium text-slate-900">{currentPatient.medicalLimitations || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Allergies:</span>{' '}
                  <span className="font-medium text-slate-900">{currentPatient.allergies || 'None'}</span>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {docs.map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{d.title}</div>
                    <div className="text-xs text-slate-500">
                      {d.category} · {d.documentDate} · Status: {d.status.replace('_', ' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDocId(d.id);
                      onNavigate('doctor-verification');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap"
                  >
                    Verify / Inspect
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Exercise Performance, Pain Reports & Missed Sessions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Exercise Sessions</h3>
              {sessions.length === 0 ? (
                <p className="text-xs text-slate-500">No sessions recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {sessions.slice(0, 5).map((s) => {
                    const style = getUnifiedStatusBadgeStyle(resolveExerciseSessionActivityStatus(s.status));
                    return (
                      <div key={s.id} className="p-3 rounded-lg bg-slate-50 text-xs flex justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{s.exerciseName}</div>
                          <div className="text-slate-500">
                            {new Date(s.createdAt).toLocaleDateString()} · {s.handSide} hand
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular space-y-1">
                          <div className="font-bold text-slate-900">
                            {s.completedReps}/{s.targetReps}
                          </div>
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${style.badgeClass}`}>
                            {style.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Pain Reports & Missed Gaps</h3>
              {painReports.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className={`p-3 rounded-lg border text-xs ${
                    r.safetyAlertTriggered ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>Pain: {r.painLevel}/10 ({r.location})</span>
                    <span>{new Date(r.createdAt).toLocaleDateString()}</span>
                  </div>
                  {r.comments && <p className="text-slate-600 mt-1">{r.comments}</p>}
                </div>
              ))}
              {gapLogs.slice(0, 2).map((g) => (
                <div key={g.id} className="p-3 rounded-lg bg-amber-50 border border-amber-100 text-xs">
                  <span className="font-semibold text-amber-900">Missed: {g.missedItemTitle}</span> · Reason:{' '}
                  {g.reason}
                </div>
              ))}
            </div>
          </div>

          {/* Patient Medicine Schedules & Approval Controls */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-600" />
                Patient Medicine Schedules & Approval Status ({medicineSchedules.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  resetMedForm();
                  setShowAddMed(true);
                }}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                + Prescribe Medicine
              </button>
            </div>
            {medicineSchedules.length === 0 ? (
              <p className="text-xs text-slate-500">No medicine entries for this patient.</p>
            ) : (
              <div className="space-y-2.5">
                {medicineSchedules.map((med) => {
                  const approved = isMedicineScheduleApproved(med);
                  return (
                    <div
                      key={med.id}
                      className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                        approved ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/60 border-amber-200'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{med.medicineName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                              approved
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {approved ? 'Doctor Approved & Active' : 'Doctor Approval Required'}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Dosage: {med.dosage}
                          {med.numberOfTablets ? ` · Tablets: ${med.numberOfTablets}` : ''} · Time: {med.timing} ·{' '}
                          {formatFoodInstructionLabel(med.foodInstruction, med.relatedMeal)}
                        </div>
                        {med.specialInstructions && (
                          <div className="text-slate-500">Note: {med.specialInstructions}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditMedicine(med)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-teal-800 bg-white border border-teal-200 hover:bg-teal-50 rounded-lg"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {approved ? 'Edit' : 'Enter & Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMedicine(med.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                          aria-label="Delete medicine schedule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Exercise Demonstration Videos Upload & Management */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Video className="w-4 h-4 text-teal-600" />
                  Exercise Demonstration Videos (MP4 / WebM)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload or replace demonstration videos shown to patients in the Step-by-Step Exercise Guide.
                </p>
              </div>
            </div>

            {videoManageError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {videoManageError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(Object.keys(EXERCISE_VISUAL_GUIDES) as FingerExerciseType[]).map((exType) => {
                const guide = EXERCISE_VISUAL_GUIDES[exType];
                const info = exerciseDemoVideos[exType] ?? DEFAULT_EXERCISE_DEMO_VIDEOS[exType];
                const isBusy = uploadingVideoType === exType;
                return (
                  <div
                    key={exType}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-slate-900">{guide.exerciseName}</div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase whitespace-nowrap ${
                            info.available
                              ? info.isCustomUpload
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {info.available
                            ? info.isCustomUpload
                              ? 'Custom Video'
                              : 'Default Demo'
                            : 'Unavailable'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {info.available ? info.fileName : 'Exercise demonstration video is not available yet.'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {isBusy ? 'Saving...' : info.available ? 'Replace Video' : 'Upload Video'}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,.mp4,.webm"
                          disabled={isBusy}
                          className="hidden"
                          onChange={(e) => {
                            const chosen = e.target.files?.[0] || null;
                            e.target.value = '';
                            handleUploadDemoVideo(exType, chosen);
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => setPreviewVideoType(exType)}
                        className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
                      >
                        Preview
                      </button>

                      {info.isCustomUpload && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVideoStateAction(exType, 'restore')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore Default
                        </button>
                      )}

                      {info.available && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleVideoStateAction(exType, 'remove')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg ml-auto"
                          aria-label={`Remove ${guide.exerciseName} video`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {previewVideoType && (
        <StepByStepExerciseGuideModal
          isOpen={Boolean(previewVideoType)}
          exerciseType={previewVideoType}
          onClose={() => setPreviewVideoType(null)}
          onStartExercise={() => {
            setPreviewVideoType(null);
            onNavigate('exercise-monitoring');
          }}
        />
      )}
    </div>
  );
};

export const DoctorVerificationPage: React.FC<DoctorPagesProps> = ({
  onNavigate,
  selectedDocId,
  onSelectDocId,
}) => {
  const { workspace, apiFetch, refreshWorkspace } = useAuth();
  const docs = workspace?.medicalDocuments || [];
  const activeDoc = docs.find((d) => d.id === selectedDocId) || docs[0] || null;
  const extraction = activeDoc
    ? workspace?.extractedInstructions.find((e) => e.documentId === activeDoc.id) || null
    : null;
  const existingApprovals = activeDoc
    ? workspace?.doctorApprovals.filter((a) => a.documentId === activeDoc.id) || []
    : [];

  const [correctedOcrText, setCorrectedOcrText] = useState(extraction?.rawOcrText || '');
  const [approvedInstructions, setApprovedInstructions] = useState(extraction?.doctorInstructions || '');
  const [precautions, setPrecautions] = useState(extraction?.precautions || '');
  const [changesMade, setChangesMade] = useState('');
  const [clinicianNotes, setClinicianNotes] = useState('');
  const [editableExercises, setEditableExercises] = useState<
    Array<{
      title: string;
      exerciseType: FingerExerciseType;
      targetReps: number;
      sets: number;
      frequency: string;
      durationMinutes: number;
      instructions: string;
      precautions: string;
    }>
  >([]);
  const [editableMedicines, setEditableMedicines] = useState<
    Array<{
      medicineName: string;
      dosage: string;
      numberOfTablets: string;
      timing: string;
      frequency: string;
      foodInstruction: FoodInstructionType;
      relatedMeal: string;
      specialInstructions: string;
      notes: string;
    }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setCorrectedOcrText(extraction?.rawOcrText || '');
    setApprovedInstructions(extraction?.doctorInstructions || '');
    setPrecautions(extraction?.precautions || 'Move strictly within a comfortable pain-free range.');
    setEditableExercises(
      (extraction?.exercises || []).map((ex) => ({
        title: ex.name,
        exerciseType:
          ex.mappedExerciseType && ex.mappedExerciseType !== 'other'
            ? ex.mappedExerciseType
            : 'finger_open_close',
        targetReps: parseInt(ex.repetitions, 10) || 5,
        sets: 1,
        frequency: ex.frequency || 'Twice daily',
        durationMinutes: parseInt(ex.duration, 10) || 3,
        instructions: `${ex.name} — ${ex.repetitions}`,
        precautions: extraction?.precautions || 'Stop if pain occurs.',
      }))
    );
    setEditableMedicines(
      (extraction?.medicines || []).map((m) => ({
        medicineName: m.name,
        dosage: m.dosage,
        numberOfTablets: '',
        timing: m.timing,
        frequency: m.frequency,
        foodInstruction: 'independent' as FoodInstructionType,
        relatedMeal: '',
        specialInstructions: '',
        notes: '',
      }))
    );
  }, [activeDoc?.id, extraction?.id]);

  if (!activeDoc) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
        No uploaded documents available for verification.
      </div>
    );
  }

  const submitDecision = async (decision: 'approved' | 'edited' | 'rejected') => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/doctor/verify/${activeDoc.id}`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          approvedInstructions,
          changesMade,
          clinicianNotes,
          precautions,
          correctedOcrText,
          exercises: editableExercises,
          medicines: editableMedicines,
        }),
      });
      await refreshWorkspace();
      setFeedback(`Document ${decision.toUpperCase()} and revision log saved.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctor Document Verification & Plan Approval</h1>
          <p className="text-sm text-slate-600 mt-1">
            Verify OCR text, correct ambiguities, and approve exercises or prescriptions before activation.
          </p>
        </div>

        <select
          value={activeDoc.id}
          onChange={(e) => onSelectDocId(e.target.value)}
          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg"
        >
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} ({d.status})
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => onNavigate('doctor-dashboard')}
            className="font-semibold underline"
          >
            Back to Doctor Dashboard
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Original Document Viewer */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Uploaded Document Viewer</h2>
            <span className="text-xs text-slate-500">{activeDoc.documentDate}</span>
          </div>
          <AuthorizedDocPreview document={activeDoc} />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              OCR Text Correction
            </label>
            <textarea
              rows={5}
              value={correctedOcrText}
              onChange={(e) => setCorrectedOcrText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Right: Clinician Verification Controls */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <FileCheck2 className="w-4 h-4 text-teal-600" />
            Clinician Review & Instruction Editing
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Approved Clinical Instructions
              </label>
              <textarea
                rows={3}
                value={approvedInstructions}
                onChange={(e) => setApprovedInstructions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Precautions</label>
              <input
                type="text"
                value={precautions}
                onChange={(e) => setPrecautions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {/* Verified Exercises Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Exercise Instructions to Activate ({editableExercises.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEditableExercises((prev) => [
                      ...prev,
                      {
                        title: 'Finger Open and Close',
                        exerciseType: 'finger_open_close',
                        targetReps: 5,
                        sets: 1,
                        frequency: 'Twice daily',
                        durationMinutes: 3,
                        instructions: 'Gentle controlled movement.',
                        precautions,
                      },
                    ])
                  }
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  + Add Exercise
                </button>
              </div>
              {editableExercises.map((ex, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={ex.title}
                    onChange={(e) => {
                      const next = [...editableExercises];
                      next[i].title = e.target.value;
                      setEditableExercises(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <select
                    value={ex.exerciseType}
                    onChange={(e) => {
                      const next = [...editableExercises];
                      next[i].exerciseType = e.target.value as FingerExerciseType;
                      setEditableExercises(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="finger_open_close">Finger Open & Close</option>
                    <option value="finger_spread_close">Finger Spread & Close</option>
                    <option value="thumb_fingertip_touch">Thumb-to-Fingertip</option>
                    <option value="individual_finger_bend">Individual Finger Bend</option>
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={ex.targetReps}
                      onChange={(e) => {
                        const next = [...editableExercises];
                        next[i].targetReps = Number(e.target.value) || 5;
                        setEditableExercises(next);
                      }}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-lg bg-white"
                    />
                    <span className="text-xs text-slate-500">reps</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Verified Medicines Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Medicine Schedule Items ({editableMedicines.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEditableMedicines((prev) => [
                      ...prev,
                      {
                        medicineName: '',
                        dosage: '',
                        numberOfTablets: '1 tablet',
                        timing: '8:00 AM',
                        frequency: 'Once daily',
                        foodInstruction: 'independent',
                        relatedMeal: '',
                        specialInstructions: '',
                        notes: '',
                      },
                    ])
                  }
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  + Add Medicine
                </button>
              </div>
              {editableMedicines.map((med, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Medicine name"
                    value={med.medicineName}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].medicineName = e.target.value;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Dosage"
                    value={med.dosage}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].dosage = e.target.value;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Timing (e.g. 2:00 PM)"
                    value={med.timing}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].timing = e.target.value;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Tablets (e.g. 1 tablet)"
                    value={med.numberOfTablets}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].numberOfTablets = e.target.value;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <select
                    value={med.foodInstruction}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].foodInstruction = e.target.value as FoodInstructionType;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="before_food">Before food</option>
                    <option value="after_food">After food</option>
                    <option value="with_food">With food</option>
                    <option value="independent">Independent of food</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Special instructions"
                    value={med.specialInstructions}
                    onChange={(e) => {
                      const next = [...editableMedicines];
                      next[i].specialInstructions = e.target.value;
                      setEditableMedicines(next);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Changes Made</label>
                <input
                  type="text"
                  value={changesMade}
                  onChange={(e) => setChangesMade(e.target.value)}
                  placeholder="Summary of any OCR or dosage edits"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Clinician Notes</label>
                <input
                  type="text"
                  value={clinicianNotes}
                  onChange={(e) => setClinicianNotes(e.target.value)}
                  placeholder="Review notes"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitDecision('approved')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve & Activate
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitDecision('edited')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                <ClipboardCheck className="w-4 h-4" />
                Save Edits & Approve
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitDecision('rejected')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg"
              >
                <XCircle className="w-4 h-4" />
                Reject / Request Re-Upload
              </button>
            </div>
          </div>

          {/* Revision History */}
          {existingApprovals.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-800">Revision & Approval Audit Log</div>
              {existingApprovals.map((apr) => (
                <div key={apr.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs space-y-1">
                  <div className="font-semibold text-slate-900">
                    {apr.decision.toUpperCase()} by {apr.doctorName} · {new Date(apr.approvedAt).toLocaleString()}
                  </div>
                  <div className="text-slate-600">{apr.changesMade}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
