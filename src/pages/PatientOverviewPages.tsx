import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  FileText,
  HeartPulse,
  Pill,
  Save,
  UserCircle2,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import type { AppPage } from '../types/rehab';
import {
  buildChronologicalDailyTimeline,
  getEffectiveExerciseScheduledTime,
  getLocalDateKey,
  getStoredGracePeriodMinutes,
  getUnifiedStatusBadgeStyle,
  resolveExercisePlanDailyStatus,
  resolveScheduledActivityStatus,
} from '../utils/scheduleReminders';

interface PatientOverviewProps {
  onNavigate: (page: AppPage) => void;
}

export const PatientDashboardPage: React.FC<PatientOverviewProps> = ({ onNavigate }) => {
  const { user, workspace } = useAuth();
  const profile = workspace?.patientProfile;
  const activePlans = workspace?.exercisePlans.filter((p) => p.status === 'active') || [];
  const sessions = workspace?.exerciseSessions || [];
  const meds = workspace?.medicineConfirmations || [];
  const painReports = workspace?.painReports || [];
  const appointments = workspace?.appointments.filter((a) => a.status === 'upcoming') || [];
  const approvals = workspace?.doctorApprovals || [];
  const gapLogs = workspace?.gapLogs || [];

  const totalReps = sessions.reduce((acc, s) => acc + s.completedReps, 0);
  const latestPain = painReports[0];
  const pendingDocs = workspace?.medicalDocuments.filter((d) => d.status === 'pending_doctor').length || 0;
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);
  const now = new Date(nowTick);
  const localDate = getLocalDateKey(now);
  const gracePeriodMinutes = getStoredGracePeriodMinutes();
  const todayMeds = meds.filter((m) => m.reminderDate === localDate);
  const displayedMeds = todayMeds.length > 0 ? todayMeds : meds;
  const dailyTimeline = buildChronologicalDailyTimeline({
    foodSchedules: workspace?.foodSchedules || [],
    foodConfirmations: workspace?.foodConfirmations || [],
    medicineSchedules: workspace?.medicineSchedules || [],
    medicineConfirmations: meds,
    exercisePlans: activePlans,
    exerciseSessions: sessions,
    gapLogs,
    localDate,
    now,
    gracePeriodMinutes,
  });
  const missedDailyActivities = dailyTimeline.filter((item) => item.status === 'missed');

  const chartData = [...sessions]
    .slice(0, 7)
    .reverse()
    .map((s) => ({
      date: new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      reps: s.completedReps,
    }));

  return (
    <div className="space-y-6">
      {/* Welcome Row */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={user?.avatarUrl || '/src/assets/images/avatar_patient_ananya_1795673789461.jpg'}
            alt={profile?.fullName || user?.fullName || 'Patient'}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-slate-200 bg-slate-100"
          />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome back, {profile?.fullName || user?.fullName}
            </h1>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
              <span>ID: {profile?.patientCode || 'Pending'}</span>
              <span aria-hidden="true">·</span>
              <span>Clinician: {profile?.assignedDoctorName || 'Unassigned'}</span>
              <span aria-hidden="true">·</span>
              <span>Language: {profile?.preferredLanguage === 'ta' ? 'Tamil' : 'English'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('pain-tracking')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <HeartPulse className="w-4 h-4 text-rose-600" />
            Log Pain Check
          </button>
          <button
            type="button"
            onClick={() => onNavigate('exercise-monitoring')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            Launch Camera Exercise
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Approved Exercises</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {activePlans.length}
          </div>
          <div className="text-xs text-teal-700 mt-1">Verified by clinician</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Tracked Repetitions</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">{totalReps}</div>
          <div className="text-xs text-slate-500 mt-1">{sessions.length} camera sessions</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Latest Pain Rating</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {latestPain ? `${latestPain.painLevel}/10` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {latestPain ? latestPain.location : 'No pain reports yet'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Upcoming Follow-Up</div>
          <div className="text-lg font-bold text-slate-900 mt-1 truncate">
            {appointments[0] ? appointments[0].scheduledDate : 'None scheduled'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {appointments[0] ? appointments[0].scheduledTime : 'Schedule under Appointments'}
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today's Doctor-Approved Recovery Schedule */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-slate-900">
              Today&apos;s Doctor-Approved Exercises
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('exercise-plan')}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
            >
              View Full Plan
            </button>
          </div>

          {activePlans.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">
                No doctor-approved exercises active yet.
              </p>
              <p className="text-xs text-slate-500">
                Upload a hospital or physiotherapy document for clinician verification.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('upload-document')}
                className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg"
              >
                Upload Medical Record
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activePlans.map((plan, index) => {
                const { status: exStatus } = resolveExercisePlanDailyStatus({
                  plan,
                  sessions,
                  gapLogs,
                  localDate,
                  now,
                  gracePeriodMinutes,
                  fallbackScheduledTime: getEffectiveExerciseScheduledTime(plan, index),
                });
                const badgeStyle = getUnifiedStatusBadgeStyle(exStatus);
                return (
                  <div
                    key={plan.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{plan.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${badgeStyle.badgeClass}`}
                        >
                          {badgeStyle.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {plan.targetReps} reps · {plan.frequency} · Verified by {plan.verifiedByDoctorName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('exercise-monitoring')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Practice Live
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Mini Rep Trend Chart */}
          {chartData.length > 0 && (
            <div className="pt-4 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-600 mb-3">
                Recent Tracked Repetitions
              </div>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="reps"
                      stroke="#0D9488"
                      fill="#CCFBF1"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Reminders, Doctor Notes, Gaps */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-600" />
                Upcoming Medicine Reminders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('medicine-reminders')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Open
              </button>
            </div>
            {displayedMeds.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                No medicine prescriptions are active in your current record. Verified prescriptions added by your doctor will appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {displayedMeds.slice(0, 3).map((m) => {
                  const resolvedStatus = resolveScheduledActivityStatus({
                    persistedStatus: m.status,
                    scheduledTime: m.scheduledTime,
                    reminderDate: m.reminderDate,
                    snoozedUntil: m.snoozedUntil,
                    now,
                    gracePeriodMinutes,
                  });
                  const badgeStyle = getUnifiedStatusBadgeStyle(resolvedStatus);
                  return (
                    <div key={m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{m.medicineName}</div>
                        <div className="text-slate-500">{m.dosage} · {m.scheduledTime}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${badgeStyle.badgeClass}`}>
                        {badgeStyle.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Latest Doctor Instructions
              </h2>
              {pendingDocs > 0 && (
                <span className="text-xs font-medium text-amber-700">
                  {pendingDocs} pending review
                </span>
              )}
            </div>
            {approvals[0] ? (
              <div className="space-y-2 text-xs text-slate-600">
                <p className="text-slate-900 font-medium">{approvals[0].approvedInstructions}</p>
                <p>Precautions: {approvals[0].precautions}</p>
                <div className="text-slate-400">
                  Verified by {approvals[0].doctorName} · {new Date(approvals[0].approvedAt).toLocaleDateString()}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No clinician verification entries yet.</p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Missed Activity & Gap Check
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('recovery-gap-detector')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Gap Detector
              </button>
            </div>
            {missedDailyActivities.length > 0 && (
              <div className="space-y-2">
                {missedDailyActivities.slice(0, 4).map((item) => (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-lg bg-red-50/70 border border-red-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {item.title}{' '}
                        <span className="text-[11px] font-medium text-slate-500">
                          · {item.kind === 'medicine' ? 'Medicine' : item.kind === 'exercise' ? 'Exercise' : 'Food'}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {item.scheduledTime} · {item.subtitle}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-red-100 text-red-800 shrink-0">
                      MISSED
                    </span>
                  </div>
                ))}
              </div>
            )}
            {gapLogs[0] ? (
              <div className="text-xs text-slate-600 space-y-1">
                <div className="font-medium text-slate-900">
                  Last logged gap: {gapLogs[0].missedItemTitle} ({gapLogs[0].reason})
                </div>
                <div>Suggested reminder time: {gapLogs[0].suggestedReminderTime}</div>
              </div>
            ) : missedDailyActivities.length === 0 ? (
              <p className="text-xs text-slate-500">No missed activity gaps logged.</p>
            ) : null}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-600" />
                Medical Records
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {workspace?.medicalDocuments.length || 0} documents archived
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('upload-document')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
            >
              Upload Record
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-teal-600" />
                Next Follow-Up
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {appointments[0]
                  ? `${appointments[0].scheduledDate} at ${appointments[0].scheduledTime}`
                  : 'No appointment scheduled'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              Manage
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PatientProfilePage: React.FC = () => {
  const { workspace, apiFetch, refreshWorkspace } = useAuth();
  const p = workspace?.patientProfile;

  const [form, setForm] = useState({
    fullName: p?.fullName || '',
    age: p?.age || 28,
    dob: p?.dob || '',
    gender: p?.gender || '',
    phone: p?.phone || '',
    address: p?.address || '',
    emergencyContact: p?.emergencyContact || '',
    medicalConditions: p?.medicalConditions || '',
    previousSurgeries: p?.previousSurgeries || '',
    allergies: p?.allergies || '',
    currentMedications: p?.currentMedications || '',
    medicalLimitations: p?.medicalLimitations || '',
    rehabHistory: p?.rehabHistory || '',
    preferredLanguage: p?.preferredLanguage || ('en' as 'en' | 'ta'),
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errNotice, setErrNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;
    setForm({
      fullName: p.fullName || '',
      age: p.age || 28,
      dob: p.dob || '',
      gender: p.gender || '',
      phone: p.phone || '',
      address: p.address || '',
      emergencyContact: p.emergencyContact || '',
      medicalConditions: p.medicalConditions || '',
      previousSurgeries: p.previousSurgeries || '',
      allergies: p.allergies || '',
      currentMedications: p.currentMedications || '',
      medicalLimitations: p.medicalLimitations || '',
      rehabHistory: p.rehabHistory || '',
      preferredLanguage: p.preferredLanguage || 'en',
    });
  }, [p]);

  if (!p) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">
        Patient profile is available when signed into a patient account.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setErrNotice(null);
    try {
      await apiFetch('/api/patient-profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await refreshWorkspace();
      setSavedNotice('Patient personal and medical profile updated successfully.');
    } catch (err) {
      setErrNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <UserCircle2 className="w-7 h-7 text-teal-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Profile & Medical Background</h1>
          <p className="text-xs text-slate-500">
            Patient ID: {p.patientCode} · Email: {p.email} · Assigned Clinician: {p.assignedDoctorName}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
            Personal Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
              <input
                type="number"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender (Optional)</label>
              <input
                type="text"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Preferred Language</label>
              <select
                value={form.preferredLanguage}
                onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value as 'en' | 'ta' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="en">English</option>
                <option value="ta">Tamil (தமிழ்)</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact</label>
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
            Medical & Rehabilitation History
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Previous Medical Conditions
              </label>
              <textarea
                rows={2}
                value={form.medicalConditions}
                onChange={(e) => setForm({ ...form, medicalConditions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Previous Surgeries
              </label>
              <textarea
                rows={2}
                value={form.previousSurgeries}
                onChange={(e) => setForm({ ...form, previousSurgeries: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Allergies</label>
              <input
                type="text"
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Medications</label>
              <input
                type="text"
                value={form.currentMedications}
                onChange={(e) => setForm({ ...form, currentMedications: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Medical Limitations</label>
              <textarea
                rows={2}
                value={form.medicalLimitations}
                onChange={(e) => setForm({ ...form, medicalLimitations: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Previous Rehabilitation History
              </label>
              <textarea
                rows={2}
                value={form.rehabHistory}
                onChange={(e) => setForm({ ...form, rehabHistory: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {savedNotice}
          </div>
        )}
        {errNotice && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errNotice}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Profile...' : 'Save Medical Profile'}
          </button>
        </div>
      </form>
    </div>
  );
};
