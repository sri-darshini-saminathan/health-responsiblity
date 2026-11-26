import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FolderHeart,
  HeartHandshake,
  Lock,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, CaregiverAccess } from '../types/rehab';
import { exportRecoveryPassportPdf } from '../utils/pdfPassport';
import {
  getUnifiedStatusBadgeStyle,
  resolveExerciseSessionActivityStatus,
  resolveScheduledActivityStatus,
} from '../utils/scheduleReminders';

export const DigitalRecoveryPassportPage: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'document' | 'approval' | 'exercise' | 'medicine' | 'pain' | 'appointment'>('ALL');
  const [shareRecipient, setShareRecipient] = useState('Consulting Orthopedic Specialist');
  const [creatingShare, setCreatingShare] = useState(false);

  const timelineItems = useMemo(() => {
    if (!workspace) return [];
    const items: Array<{
      id: string;
      type: 'document' | 'approval' | 'exercise' | 'medicine' | 'pain' | 'appointment';
      date: string;
      title: string;
      detail: string;
    }> = [];

    for (const d of workspace.medicalDocuments) {
      items.push({
        id: d.id,
        type: 'document',
        date: d.createdAt,
        title: `Medical Document: ${d.title}`,
        detail: `${d.category} · ${d.documentDate} · Status: ${d.status.replace('_', ' ')}`,
      });
    }
    for (const a of workspace.doctorApprovals) {
      items.push({
        id: a.id,
        type: 'approval',
        date: a.approvedAt,
        title: `Clinician ${a.decision.toUpperCase()}: ${a.doctorName}`,
        detail: a.approvedInstructions,
      });
    }
    for (const s of workspace.exerciseSessions) {
      const exLabel = getUnifiedStatusBadgeStyle(resolveExerciseSessionActivityStatus(s.status)).label;
      items.push({
        id: s.id,
        type: 'exercise',
        date: s.createdAt,
        title: `Exercise Session: ${s.exerciseName}`,
        detail: `${s.completedReps}/${s.targetReps} reps · ${s.durationSeconds}s · ${s.handSide} hand · Status: ${exLabel}`,
      });
    }
    for (const m of workspace.medicineConfirmations) {
      const medStatus = resolveScheduledActivityStatus({
        persistedStatus: m.status,
        scheduledTime: m.scheduledTime,
        reminderDate: m.reminderDate,
        snoozedUntil: m.snoozedUntil,
      });
      const medLabel = getUnifiedStatusBadgeStyle(medStatus).label;
      items.push({
        id: m.id,
        type: 'medicine',
        date: m.confirmedAt || m.reminderDate,
        title: `Medicine Confirmation: ${m.medicineName} (${m.dosage})`,
        detail: `${m.reminderDate} ${m.scheduledTime} · Status: ${medLabel}`,
      });
    }
    for (const r of workspace.painReports) {
      items.push({
        id: r.id,
        type: 'pain',
        date: r.createdAt,
        title: `Pain Report: ${r.painLevel}/10 (${r.location})`,
        detail: `${r.timingContext.replace('_', ' ')} · ${r.comments || 'No additional comments'}`,
      });
    }
    for (const apt of workspace.appointments) {
      items.push({
        id: apt.id,
        type: 'appointment',
        date: apt.createdAt,
        title: `Appointment: ${apt.title}`,
        detail: `${apt.scheduledDate} ${apt.scheduledTime} with ${apt.doctorName} (${apt.status})`,
      });
    }

    return items
      .filter((item) => typeFilter === 'ALL' || item.type === typeFilter)
      .filter((item) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return item.title.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workspace, typeFilter, search]);

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingShare(true);
    try {
      await apiFetch('/api/passport/share', {
        method: 'POST',
        body: JSON.stringify({ recipientLabel: shareRecipient }),
      });
      await refreshWorkspace();
    } finally {
      setCreatingShare(false);
    }
  };

  if (!workspace) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Digital Recovery Passport</h1>
          <p className="text-sm text-slate-600 mt-1">
            Unified longitudinal record of medical documents, doctor approvals, camera exercise sessions, pain logs, and follow-ups.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportRecoveryPassportPdf(workspace)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Export Passport PDF
        </button>
      </div>

      {/* Patient Snapshot */}
      {workspace.patientProfile && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Patient</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">
              {workspace.patientProfile.fullName}
            </div>
            <div className="text-slate-500 font-mono-tabular">{workspace.patientProfile.patientCode}</div>
          </div>
          <div>
            <div className="text-slate-500">Condition</div>
            <div className="font-medium text-slate-900 mt-0.5">
              {workspace.patientProfile.medicalConditions || 'Not specified'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Assigned Clinician</div>
            <div className="font-medium text-slate-900 mt-0.5">
              {workspace.patientProfile.assignedDoctorName}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Approved Plans / Sessions</div>
            <div className="font-bold font-mono-tabular text-teal-800 mt-0.5">
              {workspace.exercisePlans.length} Plans · {workspace.exerciseSessions.length} Sessions
            </div>
          </div>
        </div>
      )}

      {/* Search, Filters & Authorized Sharing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search passport timeline..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All Events</option>
              <option value="document">Medical Documents</option>
              <option value="approval">Doctor Approvals</option>
              <option value="exercise">Exercise Sessions</option>
              <option value="medicine">Medicine Confirmations</option>
              <option value="pain">Pain Reports</option>
              <option value="appointment">Appointments</option>
            </select>
          </div>

          <div className="divide-y divide-slate-100">
            {timelineItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No passport timeline entries match your filter.
              </div>
            ) : (
              timelineItems.map((item) => (
                <div key={`${item.type}_${item.id}`} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                    <span className="text-[11px] font-mono-tabular text-slate-500 whitespace-nowrap">
                      {new Date(item.date).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{item.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Share2 className="w-4 h-4 text-teal-600" />
            Secure Authorized Sharing
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Generate a temporary, time-limited share code so an external specialist can review your passport summary without altering records.
          </p>

          {user?.role === 'patient' && (
            <form onSubmit={handleCreateShare} className="space-y-3">
              <input
                type="text"
                value={shareRecipient}
                onChange={(e) => setShareRecipient(e.target.value)}
                placeholder="Recipient name or clinic"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={creatingShare}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                {creatingShare ? 'Creating Code...' : 'Create 7-Day Share Code'}
              </button>
            </form>
          )}

          {workspace.passportShares.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {workspace.passportShares.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs">
                  <div className="font-mono-tabular font-bold text-teal-900">Code: {s.shareCode}</div>
                  <div className="text-teal-800 mt-0.5">{s.recipientLabel}</div>
                  <div className="text-[11px] text-teal-700 mt-0.5">
                    Expires {new Date(s.expiresAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CaregiverDashboardPage: React.FC<{ onNavigate: (page: AppPage) => void }> = ({
  onNavigate,
}) => {
  const { workspace } = useAuth();
  const patient = workspace?.patientProfile;
  const sessions = workspace?.exerciseSessions || [];
  const painReports = workspace?.painReports || [];
  const meds = workspace?.medicineConfirmations || [];
  const appointments = workspace?.appointments || [];
  const gapLogs = workspace?.gapLogs || [];

  if (!patient) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <HeartHandshake className="w-8 h-8 text-teal-600 mx-auto" />
        <div className="text-base font-bold text-slate-900">No Patient Access Linked Yet</div>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Ask the patient to grant caregiver access to your email under their Settings page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Caregiver Overview — {patient.fullName}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Read-only patient-authorized dashboard · Medical records, prescriptions, and doctor plans cannot be edited by caregivers.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg">
          <Lock className="w-3.5 h-3.5" />
          Read-Only Authorized View
        </div>
      </div>

      {painReports.some((r) => r.safetyAlertTriggered) && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <div>
            <div className="font-bold">Elevated Pain Alert Logged</div>
            <p className="mt-0.5">
              Ensure {patient.fullName} pauses exercises and follows up with {patient.assignedDoctorName}.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Exercise Sessions Logged</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {sessions.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Missed Activity Alerts</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {gapLogs.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Latest Pain Report</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {painReports[0] ? `${painReports[0].painLevel}/10` : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Upcoming Appointments</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {appointments.filter((a) => a.status === 'upcoming').length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Exercise Completion</h2>
            <button
              type="button"
              onClick={() => onNavigate('recovery-analytics')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Analytics
            </button>
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500">No exercises completed yet.</p>
          ) : (
            <div className="space-y-2">
              {sessions.slice(0, 5).map((s) => (
                <div key={s.id} className="p-3 rounded-lg bg-slate-50 text-xs flex justify-between">
                  <span className="font-semibold text-slate-900">{s.exerciseName}</span>
                  <span className="font-mono-tabular text-teal-800">
                    {s.completedReps}/{s.targetReps} reps
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Medicine & Appointment Status</h2>
          {meds.length === 0 ? (
            <p className="text-xs text-slate-500">No prescribed medication schedule active.</p>
          ) : (
            meds.slice(0, 3).map((m) => {
              const resolvedStatus = resolveScheduledActivityStatus({
                persistedStatus: m.status,
                scheduledTime: m.scheduledTime,
                reminderDate: m.reminderDate,
                snoozedUntil: m.snoozedUntil,
              });
              const style = getUnifiedStatusBadgeStyle(resolvedStatus);
              return (
                <div key={m.id} className="p-3 rounded-lg bg-slate-50 text-xs flex items-center justify-between gap-2">
                  <span>{m.medicineName} ({m.scheduledTime})</span>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${style.badgeClass}`}>
                    {style.label}
                  </span>
                </div>
              );
            })
          )}
          {appointments.slice(0, 2).map((a) => (
            <div key={a.id} className="p-3 rounded-lg bg-teal-50/60 border border-teal-100 text-xs">
              <div className="font-semibold text-slate-900">{a.title}</div>
              <div className="text-slate-600">
                {a.scheduledDate} at {a.scheduledTime} · {a.doctorName}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AppointmentsPage: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const appointments = workspace?.appointments || [];
  const sessions = workspace?.exerciseSessions || [];
  const painReports = workspace?.painReports || [];

  const [title, setTitle] = useState('Post-Discharge Hand Mobility Follow-Up');
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [scheduledTime, setScheduledTime] = useState('10:30 AM');
  const [locationOrType, setLocationOrType] = useState('Tele-Rehab Video Review');
  const [prepSummary, setPrepSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const generatedWeeklySummary = `Weekly Patient Recovery Summary (${workspace?.patientProfile?.fullName || 'Patient'}): Completed ${sessions.length} tracked camera exercise sessions totaling ${sessions.reduce((a, s) => a + s.completedReps, 0)} repetitions. Latest pain report: ${painReports[0] ? `${painReports[0].painLevel}/10 (${painReports[0].location})` : 'None logged'}.`;

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: workspace?.patientProfile?.id,
          title,
          scheduledDate,
          scheduledTime,
          locationOrType,
          prepSummaryNotes: prepSummary || generatedWeeklySummary,
        }),
      });
      setPrepSummary('');
      await refreshWorkspace();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Smart Follow-Up Assistant & Appointments</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage follow-up reminders, document checklists, and prepare your recovery summary before clinician reviews.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {appointments.map((apt) => (
            <div key={apt.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{apt.title}</h2>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" />
                    <span className="font-mono-tabular">{apt.scheduledDate}</span>
                    <span>·</span>
                    <span>{apt.scheduledTime}</span>
                    <span>·</span>
                    <span>{apt.locationOrType}</span>
                  </div>
                </div>
                <span className="text-xs font-semibold uppercase text-teal-700">{apt.status}</span>
              </div>
              <div className="text-xs text-slate-600">Clinician: {apt.doctorName}</div>
              {apt.prepSummaryNotes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900 mb-1">Pre-Visit Summary Notes</div>
                  {apt.prepSummaryNotes}
                </div>
              )}
              {apt.followUpReminders.length > 0 && (
                <ul className="text-xs text-slate-600 space-y-1">
                  {apt.followUpReminders.map((rem, idx) => (
                    <li key={idx} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>{rem}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-5 space-y-2">
            <div className="text-xs font-bold text-teal-900">Weekly Patient Recovery Summary</div>
            <p className="text-xs text-teal-900 leading-relaxed">{generatedWeeklySummary}</p>
          </div>

          {user?.role !== 'caregiver' && (
            <form
              onSubmit={handleSchedule}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-teal-600" />
                Schedule Follow-Up Review
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Appointment Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="text"
                    required
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Format / Location</label>
                <input
                  type="text"
                  value={locationOrType}
                  onChange={(e) => setLocationOrType(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Prepare Summary Notes for Doctor
                </label>
                <textarea
                  rows={3}
                  value={prepSummary}
                  onChange={(e) => setPrepSummary(e.target.value)}
                  placeholder="Optional: leave blank to attach auto-generated weekly recovery summary"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                {saving ? 'Scheduling...' : 'Schedule Follow-Up'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const [caregiverName, setCaregiverName] = useState('');
  const [caregiverEmail, setCaregiverEmail] = useState('');
  const [relationship, setRelationship] = useState('Family Member');
  const [saving, setSaving] = useState(false);
  const [notifMsg, setNotifMsg] = useState<string | null>(null);

  const handleGrantCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/caregiver-access', {
        method: 'POST',
        body: JSON.stringify({
          caregiverName,
          caregiverEmail,
          relationship,
          permissions: {
            viewExercises: true,
            viewMedicines: true,
            viewPain: true,
            viewAppointments: true,
            viewAnalytics: true,
          },
        }),
      });
      setCaregiverName('');
      setCaregiverEmail('');
      await refreshWorkspace();
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (grant: CaregiverAccess) => {
    await apiFetch(`/api/caregiver-access/${grant.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: grant.status === 'active' ? 'revoked' : 'active' }),
    });
    await refreshWorkspace();
  };

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      setNotifMsg('Browser Notification API unavailable.');
      return;
    }
    const res = await Notification.requestPermission();
    setNotifMsg(res === 'granted' ? 'Browser notifications enabled.' : 'Notification permission declined.');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings & Caregiver Access</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage notifications, authorized caregiver permissions, and view platform integration status.
        </p>
      </div>

      {/* Integration Status Transparency Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck className="w-4 h-4 text-teal-600" />
          Platform Integration Status
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Gemini Document AI</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {workspace?.integrationStatus.geminiConfigured
                ? 'Configured (Server-Side API)'
                : 'Awaiting GEMINI_API_KEY in Secrets'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">MediaPipe Hand Landmarker</div>
            <div className="font-semibold text-emerald-700 mt-0.5">Active (21-Point Live Webcam)</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-slate-500">Database & Auth</div>
            <div className="font-semibold text-amber-800 mt-0.5">
              {workspace?.integrationStatus.persistenceMode || 'Local Express Store'}
            </div>
          </div>
        </div>
      </div>

      {/* Browser Notifications */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Recovery & Medicine Notifications</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Receive browser alerts for exercise reminders, doctor approvals, and appointments.
          </p>
          {notifMsg && <p className="text-xs text-teal-700 mt-1">{notifMsg}</p>}
        </div>
        <button
          type="button"
          onClick={enableBrowserNotifications}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
        >
          Enable Browser Alerts
        </button>
      </div>

      {/* Caregiver Access Control (Patients Only) */}
      {user?.role === 'patient' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserPlus className="w-4 h-4 text-teal-600" />
            Authorized Caregiver Access
          </div>

          <form onSubmit={handleGrantCaregiver} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Caregiver Name"
              value={caregiverName}
              onChange={(e) => setCaregiverName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="email"
              required
              placeholder="Caregiver Email"
              value={caregiverEmail}
              onChange={(e) => setCaregiverEmail(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Relationship"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
            >
              {saving ? 'Granting...' : 'Grant Read-Only Access'}
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {workspace?.caregiverAccessList.map((g) => (
              <div key={g.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {g.caregiverName} ({g.relationship})
                  </div>
                  <div className="text-slate-500">
                    {g.caregiverEmail} · Status: {g.status.toUpperCase()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(g)}
                  className={`px-3 py-1.5 font-semibold rounded-lg ${
                    g.status === 'active'
                      ? 'text-red-700 bg-red-50 hover:bg-red-100'
                      : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                  }`}
                >
                  {g.status === 'active' ? 'Revoke Access' : 'Restore Access'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
