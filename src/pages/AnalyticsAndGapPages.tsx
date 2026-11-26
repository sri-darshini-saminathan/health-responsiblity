import React, { useState } from 'react';
import { AlertCircle, BarChart3, Clock, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import type { AppPage, GapLog } from '../types/rehab';
import {
  buildChronologicalDailyTimeline,
  getLocalDateKey,
  getStoredGracePeriodMinutes,
  getUnifiedStatusBadgeStyle,
  resolveExerciseSessionActivityStatus,
  resolveScheduledActivityStatus,
} from '../utils/scheduleReminders';

export const RecoveryAnalyticsPage: React.FC<{ onNavigate: (page: AppPage) => void }> = ({
  onNavigate,
}) => {
  const { workspace } = useAuth();
  const sessions = workspace?.exerciseSessions || [];
  const painReports = workspace?.painReports || [];
  const medicineConfirmations = workspace?.medicineConfirmations || [];
  const gapLogs = workspace?.gapLogs || [];
  const appointments = workspace?.appointments || [];

  const completedSessions = sessions.filter((s) => s.status === 'completed').length;
  const totalReps = sessions.reduce((acc, s) => acc + s.completedReps, 0);
  const takenMeds = medicineConfirmations.filter((m) => m.status === 'taken').length;
  const adherenceRate =
    sessions.length > 0 ? Math.round((completedSessions / sessions.length) * 100) : 0;

  const repChartData = [...sessions]
    .reverse()
    .map((s) => ({
      date: new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      completed: s.completedReps,
      target: s.targetReps,
    }));

  const painChartData = [...painReports]
    .reverse()
    .map((r) => ({
      date: new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      pain: r.painLevel,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recovery Activity & Adherence Analytics</h1>
          <p className="text-sm text-slate-600 mt-1">
            Interactive longitudinal charts tracking exercise completion, repetitions, pain trends, and missed sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('recovery-gap-detector')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
        >
          <Clock className="w-4 h-4" />
          Open Recovery Gap Detector
        </button>
      </div>

      {/* Activity Summary Cards (Explicitly NOT a clinical recovery score) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Session Completion Rate</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {adherenceRate}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {completedSessions} of {sessions.length} logged sessions completed
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Valid Repetitions</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">{totalReps}</div>
          <div className="text-xs text-slate-500 mt-1">Tracked via 21-landmark vision</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Medicine Confirmations</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {takenMeds} / {medicineConfirmations.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Confirmed taken</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Missed Gaps & Follow-Ups</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {gapLogs.length} / {appointments.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Gap logs / Scheduled appointments</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-600" />
            Repetition History (Completed vs Target)
          </h2>
          {repChartData.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Complete a live camera exercise session to populate repetition charts.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={repChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="completed" name="Completed Reps" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="target" name="Target Reps" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Pain Trends Over Time</h2>
          {painChartData.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">No pain trend reports yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={painChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="pain"
                    name="Pain Level (0-10)"
                    stroke="#0F172A"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#0D9488' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Follow-up & Session History Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Activity Adherence Summary Log</h2>
        <p className="text-xs text-slate-500">
          Note: Adherence figures track completed home activities and are not a clinical recovery diagnosis.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-semibold">Date</th>
                <th className="py-2 pr-4 font-semibold">Exercise</th>
                <th className="py-2 pr-4 font-semibold">Hand</th>
                <th className="py-2 pr-4 font-semibold text-right">Reps</th>
                <th className="py-2 pr-4 font-semibold text-right">Duration</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s) => {
                const style = getUnifiedStatusBadgeStyle(resolveExerciseSessionActivityStatus(s.status));
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-mono-tabular text-slate-600">
                      {new Date(s.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{s.exerciseName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{s.handSide}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-tabular text-slate-900">
                      {s.completedReps}/{s.targetReps}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-tabular text-slate-600">
                      {s.durationSeconds}s
                    </td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${style.badgeClass}`}>
                        {style.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const RecoveryGapDetectorPage: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const gapLogs = workspace?.gapLogs || [];
  const incompleteSessions = (workspace?.exerciseSessions || []).filter(
    (s) => s.status !== 'completed' && s.status !== 'skipped'
  );
  const gracePeriodMinutes = getStoredGracePeriodMinutes();
  const missedMeds = (workspace?.medicineConfirmations || []).filter(
    (m) =>
      resolveScheduledActivityStatus({
        persistedStatus: m.status,
        scheduledTime: m.scheduledTime,
        reminderDate: m.reminderDate,
        snoozedUntil: m.snoozedUntil,
        gracePeriodMinutes,
      }) === 'missed'
  );
  const missedTimelineActivities = buildChronologicalDailyTimeline({
    foodSchedules: workspace?.foodSchedules || [],
    foodConfirmations: workspace?.foodConfirmations || [],
    medicineSchedules: workspace?.medicineSchedules || [],
    medicineConfirmations: workspace?.medicineConfirmations || [],
    exercisePlans: workspace?.exercisePlans || [],
    exerciseSessions: workspace?.exerciseSessions || [],
    gapLogs,
    localDate: getLocalDateKey(),
    gracePeriodMinutes,
  }).filter((item) => item.status === 'missed');

  const [missedItemType, setMissedItemType] = useState<'exercise' | 'medicine'>('exercise');
  const [missedItemTitle, setMissedItemTitle] = useState('Evening Finger Open & Close');
  const [missedDate, setMissedDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState<GapLog['reason']>('Forgot');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Detect repeated missed reasons
  const reasonCounts = gapLogs.reduce<Record<string, number>>((acc, g) => {
    acc[g.reason] = (acc[g.reason] || 0) + 1;
    return acc;
  }, {});
  const topReason = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1])[0];

  const handleLogGap = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/gap-logs', {
        method: 'POST',
        body: JSON.stringify({ missedItemType, missedItemTitle, missedDate, reason, note }),
      });
      setNote('');
      await refreshWorkspace();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Recovery Gap Detector</h1>
        <p className="text-sm text-slate-600 mt-1">
          Identify missed sessions or medications, understand why they were missed, and adapt reminder timing without changing doctor-approved treatment instructions.
        </p>
      </div>

      {/* Pattern Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Incomplete / Paused Sessions</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {incompleteSessions.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Missed Medicine Confirmations</div>
          <div className="text-3xl font-bold font-mono-tabular text-slate-900 mt-1">
            {missedMeds.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Most Frequent Gap Pattern</div>
          <div className="text-lg font-bold text-teal-800 mt-1">
            {topReason ? `${topReason[0]} (${topReason[1]}x)` : 'No repeated pattern'}
          </div>
        </div>
      </div>

      {/* Missed Activities Detected Past Grace Period */}
      {missedTimelineActivities.length > 0 && (
        <div className="bg-white border border-red-200 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Missed Daily Activities ({missedTimelineActivities.length})
            </h2>
            <span className="text-xs text-slate-500">
              Past scheduled time + {gracePeriodMinutes}m grace period
            </span>
          </div>
          <div className="space-y-2">
            {missedTimelineActivities.map((item) => (
              <div
                key={item.key}
                className="p-3 rounded-xl bg-red-50/60 border border-red-200 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {item.title}{' '}
                    <span className="text-[11px] font-medium text-slate-500">
                      · {item.kind === 'medicine' ? 'Medicine' : item.kind === 'exercise' ? 'Exercise' : 'Food'}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    Scheduled: <span className="font-mono-tabular font-semibold">{item.scheduledTime}</span> · {item.subtitle}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase bg-red-100 text-red-800 shrink-0">
                  MISSED
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {user?.role === 'patient' && (
          <form
            onSubmit={handleLogGap}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              Log Missed Session Reason
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Activity Type</label>
              <select
                value={missedItemType}
                onChange={(e) => setMissedItemType(e.target.value as 'exercise' | 'medicine')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="exercise">Exercise Session</option>
                <option value="medicine">Medicine Dose</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Missed Activity</label>
              <input
                type="text"
                required
                value={missedItemTitle}
                onChange={(e) => setMissedItemTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={missedDate}
                onChange={(e) => setMissedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as GapLog['reason'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Forgot">Forgot</option>
                <option value="Busy">Busy</option>
                <option value="Pain">Pain</option>
                <option value="Tired">Tired</option>
                <option value="Technical issue">Technical issue</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional context..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
            >
              {saving ? 'Logging...' : 'Log Gap & Get Reminder Suggestion'}
            </button>
          </form>
        )}

        <div className={`${user?.role === 'patient' ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-2xl p-6 space-y-4`}>
          <h2 className="text-base font-bold text-slate-900">Detected Patterns & Suggested Reminder Windows</h2>
          {gapLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No adherence gaps recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {gapLogs.map((g) => (
                <div key={g.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{g.missedItemTitle}</span>
                    <span className="font-mono-tabular text-slate-500">{g.missedDate}</span>
                  </div>
                  <div className="text-slate-600">
                    Reason: <strong className="text-slate-900">{g.reason}</strong>
                    {g.note ? ` — ${g.note}` : ''}
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-teal-800 font-medium pt-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Suggested Reminder Window: {g.suggestedReminderTime}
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
