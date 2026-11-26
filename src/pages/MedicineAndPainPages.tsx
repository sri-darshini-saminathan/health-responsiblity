import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Edit3,
  HeartPulse,
  Pill,
  Plus,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import type { AppPage, FoodScheduleItem } from '../types/rehab';
import {
  buildChronologicalDailyTimeline,
  computeDailyProgressSummary,
  formatFoodInstructionLabel,
  getLocalDateKey,
  getNextMedicineReminderLabel,
  getStoredGracePeriodMinutes,
  getUnifiedStatusBadgeStyle,
  isMedicineScheduleApproved,
  normalizeScheduleTime,
  parseTimeToMinutes,
  setStoredGracePeriodMinutes,
  type DailyTimelineEntry,
} from '../utils/scheduleReminders';

export const MedicineRemindersPage: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const schedules = workspace?.medicineSchedules || [];
  const confirmations = workspace?.medicineConfirmations || [];
  const foodSchedules = workspace?.foodSchedules || [];
  const foodConfirmations = workspace?.foodConfirmations || [];
  const exercisePlans = workspace?.exercisePlans || [];
  const exerciseSessions = workspace?.exerciseSessions || [];
  const gapLogs = workspace?.gapLogs || [];

  const localDate = getLocalDateKey();
  const localTimeZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time',
    []
  );

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState<number>(() =>
    getStoredGracePeriodMinutes()
  );
  const [snoozePickerKey, setSnoozePickerKey] = useState<string | null>(null);

  // Skip with reason inline prompt
  const [skipPromptTarget, setSkipPromptTarget] = useState<{
    entry: DailyTimelineEntry;
    label: string;
  } | null>(null);
  const [skipReasonText, setSkipReasonText] = useState('');

  // Food schedule add/edit state
  const [showFoodForm, setShowFoodForm] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [foodForm, setFoodForm] = useState({
    mealName: '',
    scheduledTime: '8:00 AM',
    reminderMessage: '',
  });
  const [foodError, setFoodError] = useState<string | null>(null);

  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const timeline = useMemo(() => {
    const now = new Date(nowTick);
    return buildChronologicalDailyTimeline({
      foodSchedules,
      foodConfirmations,
      medicineSchedules: schedules,
      medicineConfirmations: confirmations,
      exercisePlans,
      exerciseSessions,
      gapLogs,
      localDate: getLocalDateKey(now),
      now,
      gracePeriodMinutes,
    });
  }, [
    foodSchedules,
    foodConfirmations,
    schedules,
    confirmations,
    exercisePlans,
    exerciseSessions,
    gapLogs,
    nowTick,
    gracePeriodMinutes,
  ]);

  const dailyProgress = useMemo(() => computeDailyProgressSummary(timeline), [timeline]);
  const missedTimelineEntries = useMemo(
    () => timeline.filter((t) => t.status === 'missed'),
    [timeline]
  );

  const approvedMedicines = useMemo(
    () => schedules.filter((m) => isMedicineScheduleApproved(m)),
    [schedules]
  );
  const unapprovedMedicines = useMemo(
    () => schedules.filter((m) => !isMedicineScheduleApproved(m)),
    [schedules]
  );

  const sortedFoodSchedules = useMemo(
    () =>
      [...foodSchedules].sort(
        (a, b) => (parseTimeToMinutes(a.scheduledTime) ?? 9999) - (parseTimeToMinutes(b.scheduledTime) ?? 9999)
      ),
    [foodSchedules]
  );

  const canManageFood = user?.role === 'patient' || user?.role === 'doctor';

  const handleConfirmTimelineItem = async (
    kind: 'food' | 'medicine',
    confirmationId: string,
    status: 'completed' | 'taken' | 'missed' | 'skipped',
    reason?: string
  ) => {
    setUpdatingId(confirmationId);
    try {
      const endpoint =
        kind === 'food'
          ? `/api/food-reminders/${confirmationId}/confirm`
          : `/api/medicines/${confirmationId}/confirm`;
      const payloadStatus = kind === 'food' && status === 'taken' ? 'completed' : status;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ status: payloadStatus, reason }),
      });
      await refreshWorkspace();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkEntryCompleted = async (entry: DailyTimelineEntry) => {
    const busyTarget = entry.confirmationId || entry.scheduleId;
    setUpdatingId(busyTarget);
    try {
      if (entry.kind === 'exercise') {
        const plan = exercisePlans.find((p) => p.id === entry.scheduleId);
        const nowIso = new Date().toISOString();
        await apiFetch('/api/exercise-sessions', {
          method: 'POST',
          body: JSON.stringify({
            planId: entry.scheduleId,
            exerciseType: plan?.exerciseType || entry.exerciseType || 'finger_open_close',
            exerciseName: entry.title,
            startedAt: nowIso,
            endedAt: nowIso,
            durationSeconds: (plan?.durationMinutes || 3) * 60,
            targetReps: plan?.targetReps || entry.targetReps || 5,
            completedReps: plan?.targetReps || entry.targetReps || 5,
            validCycles: plan?.targetReps || entry.targetReps || 5,
            accuracySummary: 'Marked as completed from activity schedule',
            status: 'completed',
            feedbackLog: ['Marked completed by patient'],
            handSide: 'Right',
          }),
        });
        await refreshWorkspace();
      } else if (entry.confirmationId) {
        await handleConfirmTimelineItem(
          entry.kind,
          entry.confirmationId,
          entry.kind === 'medicine' ? 'taken' : 'completed'
        );
      }
      setSnoozePickerKey(null);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSnoozeTimelineItem = async (
    entry: DailyTimelineEntry,
    minutes: 10 | 15 | 30
  ) => {
    const busyTarget = entry.confirmationId || entry.scheduleId;
    setUpdatingId(busyTarget);
    try {
      if (entry.kind === 'exercise') {
        await apiFetch(`/api/exercise-plans/${entry.scheduleId}/snooze`, {
          method: 'POST',
          body: JSON.stringify({ minutes, localDate }),
        });
      } else if (entry.confirmationId) {
        const endpoint =
          entry.kind === 'food'
            ? `/api/food-reminders/${entry.confirmationId}/snooze`
            : `/api/medicines/${entry.confirmationId}/snooze`;
        await apiFetch(endpoint, {
          method: 'POST',
          body: JSON.stringify({ minutes }),
        });
      }
      setSnoozePickerKey(null);
      setNotifStatus(`Reminder rescheduled for ${minutes} minutes later.`);
      await refreshWorkspace();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSubmitSkipReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skipPromptTarget) return;
    const { entry } = skipPromptTarget;
    const reasonText = skipReasonText.trim() || 'Skipped by patient';
    if (entry.kind === 'exercise') {
      const plan = exercisePlans.find((p) => p.id === entry.scheduleId);
      const nowIso = new Date().toISOString();
      setUpdatingId(entry.scheduleId);
      try {
        await apiFetch('/api/exercise-sessions', {
          method: 'POST',
          body: JSON.stringify({
            planId: entry.scheduleId,
            exerciseType: plan?.exerciseType || entry.exerciseType || 'finger_open_close',
            exerciseName: entry.title,
            startedAt: nowIso,
            endedAt: nowIso,
            durationSeconds: 0,
            targetReps: plan?.targetReps || entry.targetReps || 5,
            completedReps: 0,
            validCycles: 0,
            accuracySummary: 'Skipped by patient',
            status: 'skipped',
            feedbackLog: [reasonText],
            handSide: 'Right',
          }),
        });
        await refreshWorkspace();
      } finally {
        setUpdatingId(null);
      }
    } else if (entry.confirmationId) {
      await handleConfirmTimelineItem(
        entry.kind,
        entry.confirmationId,
        'skipped',
        reasonText
      );
    }
    setSkipPromptTarget(null);
    setSkipReasonText('');
  };

  const handleSaveFoodItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFoodError(null);
    const normalizedTime = normalizeScheduleTime(foodForm.scheduledTime);
    if (!normalizedTime) {
      setFoodError('Please enter a valid time in AM/PM format (for example: 8:00 AM or 1:30 PM).');
      return;
    }

    try {
      if (editingFoodId) {
        await apiFetch(`/api/food-schedule/${editingFoodId}`, {
          method: 'PUT',
          body: JSON.stringify({
            mealName: foodForm.mealName.trim(),
            scheduledTime: normalizedTime,
            reminderMessage: foodForm.reminderMessage.trim(),
            localDate,
          }),
        });
      } else {
        await apiFetch('/api/food-schedule', {
          method: 'POST',
          body: JSON.stringify({
            patientId: workspace?.patientProfile?.id,
            mealName: foodForm.mealName.trim(),
            scheduledTime: normalizedTime,
            reminderMessage: foodForm.reminderMessage.trim(),
            localDate,
          }),
        });
      }
      setShowFoodForm(false);
      setEditingFoodId(null);
      setFoodForm({ mealName: '', scheduledTime: '8:00 AM', reminderMessage: '' });
      await refreshWorkspace();
    } catch (err) {
      setFoodError(err instanceof Error ? err.message : 'Unable to save meal timing.');
    }
  };

  const handleEditFoodClick = (item: FoodScheduleItem) => {
    setEditingFoodId(item.id);
    setFoodForm({
      mealName: item.mealName,
      scheduledTime: item.scheduledTime,
      reminderMessage: item.reminderMessage,
    });
    setFoodError(null);
    setShowFoodForm(true);
  };

  const handleDeleteFoodItem = async (foodId: string) => {
    setUpdatingId(foodId);
    try {
      await apiFetch(`/api/food-schedule/${foodId}`, { method: 'DELETE' });
      await refreshWorkspace();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleResetDemoFood = async () => {
    await apiFetch('/api/food-schedule/reset-demo', {
      method: 'POST',
      body: JSON.stringify({ localDate }),
    });
    await refreshWorkspace();
    setNotifStatus('Default demo meal timings restored.');
  };

  const requestBrowserReminder = async () => {
    if (!('Notification' in window)) {
      setNotifPermission('unsupported');
      setNotifStatus(
        'Browser notifications are not supported here. In-app smart reminder banners still appear automatically while REHABMATE is open.'
      );
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      new Notification('REHABMATE Food & Medicine Reminders', {
        body:
          approvedMedicines.length > 0
            ? `Active for ${approvedMedicines[0].medicineName} (${approvedMedicines[0].timing}) and daily food schedule.`
            : 'Daily food reminder notifications are active in your local timezone.',
      });
      setNotifStatus('Browser notifications enabled.');
    } else {
      setNotifStatus(
        'Browser notification permission was not granted. In-app smart notifications will still appear while REHABMATE is open.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Food Schedule & Medicine Reminder System</h1>
          <p className="text-sm text-slate-600 mt-1">
            Chronological daily food and doctor-approved medicine schedule ({localDate} · {localTimeZone}).
          </p>
        </div>

        <button
          type="button"
          onClick={requestBrowserReminder}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <BellRing className="w-4 h-4 text-teal-600" />
          Enable Browser Reminders
        </button>
      </div>

      {/* Browser Permission Guidance */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <span>
          {notifPermission === 'granted'
            ? 'Smart Notifications: Active (in-app alerts + browser notifications while REHABMATE is open).'
            : notifPermission === 'denied'
            ? 'Browser Notification Permission Blocked: Allow notifications in browser site settings for desktop popups. In-app smart alerts remain active while REHABMATE is open.'
            : notifPermission === 'unsupported'
            ? 'In-app Smart Notifications are active while REHABMATE is open (desktop browser Notification API unavailable here).'
            : 'Browser Notification Permission Required for desktop alerts — click Enable Browser Reminders above. In-app smart notifications remain active while REHABMATE is open.'}
        </span>
        {notifStatus && <span className="font-semibold text-teal-800">{notifStatus}</span>}
      </div>

      {/* Section 6: Daily Progress Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Food</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {dailyProgress.totalFoodReminders}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Completed Food</div>
          <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
            {dailyProgress.completedFoodReminders}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Approved Medicines</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {dailyProgress.totalApprovedMedicineReminders}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Completed Medicines</div>
          <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
            {dailyProgress.completedMedicineReminders}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Reminders</div>
          <div className="text-2xl font-bold font-mono-tabular text-amber-700 mt-1">
            {dailyProgress.pendingReminders}
          </div>
          <div className="text-[11px] text-sky-700 mt-0.5">
            {dailyProgress.upcomingReminders} upcoming later
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Missed Reminders</div>
          <div className="text-2xl font-bold font-mono-tabular text-red-700 mt-1">
            {dailyProgress.missedReminders}
          </div>
        </div>
      </div>

      {/* Section 5: Chronological Daily Schedule View */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-teal-600" />
              Chronological Daily Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological Food, Medicine, and Exercise activities ({localDate} · {localTimeZone}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="px-2 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-800">
              Upcoming
            </span>
            <span className="px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
              Pending
            </span>
            <span className="px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
              Completed
            </span>
            <span className="px-2 py-1 rounded-md bg-red-50 border border-red-200 text-red-800">
              Missed
            </span>
            <span className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700">
              Skipped
            </span>
            <label className="inline-flex items-center gap-1.5 text-slate-600 pl-1">
              <span>Grace:</span>
              <select
                aria-label="Missed grace period minutes"
                value={gracePeriodMinutes}
                onChange={(e) => {
                  const updated = setStoredGracePeriodMinutes(Number(e.target.value));
                  setGracePeriodMinutes(updated);
                }}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value={15}>15 min</option>
                <option value={30}>30 min</option>
                <option value={45}>45 min</option>
                <option value={60}>60 min</option>
              </select>
            </label>
          </div>
        </div>

        {missedTimelineEntries.length > 0 && (
          <div className="p-3.5 rounded-xl bg-red-50/70 border border-red-200 space-y-1.5">
            <div className="text-xs font-bold text-red-900">
              Missed Activities ({missedTimelineEntries.length} past {gracePeriodMinutes}-minute grace period)
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-red-800">
              {missedTimelineEntries.map((item) => (
                <span key={`missed_${item.key}`} className="px-2 py-0.5 rounded bg-white border border-red-200">
                  <strong className="font-mono-tabular">{item.scheduledTime}</strong> · {item.title} (
                  {item.kind === 'medicine' ? 'Medicine' : item.kind === 'exercise' ? 'Exercise' : 'Food'})
                </span>
              ))}
            </div>
          </div>
        )}

        {skipPromptTarget && (
          <form
            onSubmit={handleSubmitSkipReason}
            className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2"
          >
            <span className="text-xs font-semibold text-slate-800 shrink-0">
              Skip {skipPromptTarget.label}:
            </span>
            <input
              type="text"
              required
              placeholder="Enter reason (e.g. Fasting, Doctor advised, Not hungry)"
              value={skipReasonText}
              onChange={(e) => setSkipReasonText(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                Save Skip
              </button>
              <button
                type="button"
                onClick={() => {
                  setSkipPromptTarget(null);
                  setSkipReasonText('');
                }}
                className="px-2.5 py-1.5 text-xs text-slate-600"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {timeline.length === 0 ? (
          <p className="text-xs text-slate-500">No active reminders scheduled for today.</p>
        ) : (
          <div className="space-y-2.5">
            {timeline.map((entry) => {
              const isCompleted = entry.status === 'completed';
              const isSkipped = entry.status === 'skipped';
              const isUpcoming = entry.status === 'upcoming';
              const isPending = entry.status === 'pending';
              const style = getUnifiedStatusBadgeStyle(entry.status);
              const busyTarget = entry.confirmationId || entry.scheduleId;
              const canAct =
                user?.role === 'patient' &&
                (entry.kind === 'exercise' || Boolean(entry.confirmationId));
              const categoryLabel =
                entry.kind === 'medicine'
                  ? 'Medicine'
                  : entry.kind === 'exercise'
                  ? 'Exercise'
                  : 'Food';

              return (
                <div
                  key={entry.key}
                  className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${style.rowClass}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-mono-tabular text-xs font-bold text-slate-900 whitespace-nowrap shrink-0">
                      {entry.scheduledTime}
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{entry.title}</span>
                        <span className="text-[11px] font-medium text-slate-600 bg-white/80 border border-slate-200 px-1.5 py-0.5 rounded">
                          {categoryLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${style.badgeClass}`}>
                          {style.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-700">{entry.subtitle}</div>
                      {(isUpcoming || isPending) && entry.effectiveTimeLabel && (
                        <div className="text-[11px] text-sky-800 font-medium">
                          Reminder rescheduled to {entry.effectiveTimeLabel}
                        </div>
                      )}
                      {isCompleted && entry.confirmedAt && (
                        <div className="text-[11px] text-emerald-800 font-medium">
                          Completed at{' '}
                          {new Date(entry.confirmedAt).toLocaleTimeString([], {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                      {entry.specialInstructions && (
                        <div className="text-[11px] text-slate-600">
                          Doctor Note: {entry.specialInstructions}
                        </div>
                      )}
                      {entry.reason && (
                        <div className="text-[11px] text-slate-500">Reason: {entry.reason}</div>
                      )}
                    </div>
                  </div>

                  {canAct && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={updatingId === busyTarget || isCompleted}
                        onClick={() => handleMarkEntryCompleted(entry)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark as Completed
                      </button>
                      {!isCompleted && !isSkipped && (
                        <>
                          <button
                            type="button"
                            disabled={updatingId === busyTarget}
                            onClick={() =>
                              setSnoozePickerKey(snoozePickerKey === entry.key ? null : entry.key)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-200 hover:bg-amber-50 rounded-lg whitespace-nowrap"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            Remind Me Later
                          </button>
                          {snoozePickerKey === entry.key && (
                            <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-lg p-1">
                              {([10, 15, 30] as const).map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  disabled={updatingId === busyTarget}
                                  onClick={() => handleSnoozeTimelineItem(entry, mins)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-amber-900 bg-white hover:bg-amber-100 border border-amber-200 rounded"
                                >
                                  {mins}m
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        disabled={updatingId === busyTarget || isCompleted}
                        onClick={() => {
                          setSkipPromptTarget({
                            entry,
                            label: entry.title,
                          });
                          setSkipReasonText('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-lg whitespace-nowrap"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip
                      </button>
                      {entry.kind !== 'exercise' && entry.confirmationId && (
                        <button
                          type="button"
                          disabled={updatingId === busyTarget || isCompleted}
                          onClick={() =>
                            handleConfirmTimelineItem(entry.kind as 'food' | 'medicine', entry.confirmationId!, 'missed')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 disabled:opacity-40 rounded-lg whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          Missed
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 1 + Sections 2 & 3 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Food Reminder Customization */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Utensils className="w-4 h-4 text-teal-600" />
                Daily Food Schedule
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                General demo reminders — not medically prescribed meal timings. Customize to fit your routine and doctor&apos;s advice.
              </p>
            </div>
            {canManageFood && (
              <div className="flex items-center gap-2">
                {user?.role === 'patient' && (
                  <button
                    type="button"
                    onClick={handleResetDemoFood}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Demo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingFoodId(null);
                    setFoodForm({ mealName: '', scheduledTime: '8:00 AM', reminderMessage: '' });
                    setFoodError(null);
                    setShowFoodForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Meal
                </button>
              </div>
            )}
          </div>

          {showFoodForm && canManageFood && (
            <form
              onSubmit={handleSaveFoodItem}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="text-xs font-bold text-slate-800">
                {editingFoodId ? 'Edit Meal Reminder' : 'Add Custom Meal Reminder'}
              </div>
              {foodError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {foodError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Meal Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Breakfast"
                    value={foodForm.mealName}
                    onChange={(e) => setFoodForm({ ...foodForm, mealName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Scheduled Time (AM/PM)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 8:00 AM"
                    value={foodForm.scheduledTime}
                    onChange={(e) => setFoodForm({ ...foodForm, scheduledTime: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reminder Message</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Time for breakfast"
                    value={foodForm.reminderMessage}
                    onChange={(e) => setFoodForm({ ...foodForm, reminderMessage: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowFoodForm(false);
                    setEditingFoodId(null);
                  }}
                  className="px-3 py-1.5 text-xs text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
                >
                  {editingFoodId ? 'Save Changes' : 'Add Food Reminder'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {sortedFoodSchedules.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <span>{item.mealName}</span>
                    <span className="font-mono-tabular text-xs font-bold text-teal-700">
                      {item.scheduledTime}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{item.reminderMessage}</div>
                </div>
                {canManageFood && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditFoodClick(item)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                      aria-label={`Edit ${item.mealName}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => handleDeleteFoodItem(item.id)}
                      className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg"
                      aria-label={`Delete ${item.mealName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Sections 2 & 3: Medicine Reminders & Clear Food/Medicine Instructions */}
        <div className="lg:col-span-6 space-y-6">
          {/* Approved Active Medicine Reminders */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Pill className="w-4 h-4 text-teal-600" />
              Doctor-Approved Medicine Reminders ({approvedMedicines.length})
            </h2>

            {approvedMedicines.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
                <div className="font-semibold text-slate-900">No Active Approved Prescriptions</div>
                <p>
                  Medicine reminders activate only after your doctor enters and approves your verified prescription.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {approvedMedicines.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">Medicine: {s.medicineName}</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                        Doctor Approved
                      </span>
                    </div>
                    <div className="text-slate-700">
                      <span className="font-semibold">Dosage:</span> {s.dosage}
                      {s.numberOfTablets ? ` (${s.numberOfTablets})` : ''}
                    </div>
                    <div className="text-slate-700">
                      <span className="font-semibold">Time:</span>{' '}
                      <span className="font-mono-tabular">{s.timing}</span> · {s.frequency}
                    </div>
                    <div className="text-slate-700">
                      <span className="font-semibold">Food instruction:</span>{' '}
                      {formatFoodInstructionLabel(s.foodInstruction, s.relatedMeal)}
                    </div>
                    {(s.specialInstructions || s.notes) && (
                      <div className="text-slate-700">
                        <span className="font-semibold">Special instructions:</span>{' '}
                        {s.specialInstructions || s.notes}
                      </div>
                    )}
                    <div className="text-teal-800 font-semibold">
                      Next reminder: {getNextMedicineReminderLabel(s)}
                    </div>
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-emerald-100">
                      Start: {s.startDate || 'Active'}
                      {s.endDate ? ` · End: ${s.endDate}` : ''} · Verified by {s.verifiedByDoctorName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Unapproved / Demo Medicine Entries (Never Active Until Doctor Approves) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Awaiting Doctor Approval
            </h2>
            {unapprovedMedicines.length === 0 ? (
              <p className="text-xs text-slate-500">
                No pending medicine entries awaiting doctor approval.
              </p>
            ) : (
              <div className="space-y-3">
                {unapprovedMedicines.map((med) => (
                  <div
                    key={med.id}
                    className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1.5"
                  >
                    <div className="font-bold text-slate-900">Medicine Name: {med.medicineName}</div>
                    <div className="text-slate-700">Dosage: {med.dosage || 'Not specified'}</div>
                    <div className="text-slate-700">Timing: {med.timing || 'Awaiting doctor instructions'}</div>
                    <div className="text-slate-700">
                      Food Instruction: {formatFoodInstructionLabel(med.foodInstruction, med.relatedMeal)}
                    </div>
                    <div className="font-semibold text-amber-900 pt-1">
                      Status: Doctor Approval Required
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Inactive until a clinician verifies and enters prescription details from your medical record.
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const PainTrackingPage: React.FC<{ onNavigate: (page: AppPage) => void }> = ({ onNavigate }) => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const reports = workspace?.painReports || [];

  const [painLevel, setPainLevel] = useState(3);
  const [location, setLocation] = useState('Right hand & finger joints');
  const [timingContext, setTimingContext] = useState<'before_exercise' | 'after_exercise' | 'resting'>(
    'after_exercise'
  );
  const [swelling, setSwelling] = useState(false);
  const [discomfort, setDiscomfort] = useState(false);
  const [fatigue, setFatigue] = useState(false);
  const [difficultyPerforming, setDifficultyPerforming] = useState(false);
  const [comments, setComments] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [safetyTriggered, setSafetyTriggered] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const chartData = [...reports]
    .reverse()
    .map((r) => ({
      date: new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      pain: r.painLevel,
    }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSavedNotice(null);
    try {
      const formData = new FormData();
      formData.append('painLevel', String(painLevel));
      formData.append('location', location);
      formData.append('timingContext', timingContext);
      formData.append('swelling', String(swelling));
      formData.append('discomfort', String(discomfort));
      formData.append('fatigue', String(fatigue));
      formData.append('difficultyPerforming', String(difficultyPerforming));
      formData.append('comments', comments);
      if (photo) formData.append('image', photo);

      const res = await apiFetch<{ report: { safetyAlertTriggered: boolean } }>('/api/pain-reports', {
        method: 'POST',
        body: formData,
      });
      setSafetyTriggered(res.report.safetyAlertTriggered);
      setComments('');
      setPhoto(null);
      await refreshWorkspace();
      setSavedNotice('Pain and symptom report recorded.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pain & Symptom Tracking</h1>
        <p className="text-sm text-slate-600 mt-1">
          Log pain levels (0–10) and symptoms before or after exercises. Elevated pain or swelling pauses exercise and notifies your clinician.
        </p>
      </div>

      {(safetyTriggered || reports[0]?.safetyAlertTriggered) && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-red-900">
                Safety Notice: Exercise Paused — Contact Your Healthcare Professional
              </div>
              <p className="text-xs text-red-800 mt-0.5">
                Increased pain or swelling was reported. Do not continue exercising through pain. Please rest and contact {workspace?.patientProfile?.assignedDoctorName || 'your assigned doctor or physiotherapist'}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0"
          >
            Request Review
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {user?.role === 'patient' && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-rose-600" />
              Daily Pain Check-In
            </h2>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Pain Level (0 = None, 10 = Severe)</span>
                <span className="font-mono-tabular font-bold text-slate-900">{painLevel} / 10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={painLevel}
                onChange={(e) => setPainLevel(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pain Location</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Timing</label>
              <select
                value={timingContext}
                onChange={(e) =>
                  setTimingContext(e.target.value as 'before_exercise' | 'after_exercise' | 'resting')
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="before_exercise">Before Exercise</option>
                <option value="after_exercise">After Exercise</option>
                <option value="resting">At Rest</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={swelling} onChange={(e) => setSwelling(e.target.checked)} />
                Swelling
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={discomfort} onChange={(e) => setDiscomfort(e.target.checked)} />
                Discomfort
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={fatigue} onChange={(e) => setFatigue(e.target.checked)} />
                Fatigue
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={difficultyPerforming}
                  onChange={(e) => setDifficultyPerforming(e.target.checked)}
                />
                Exercise Difficulty
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Optional Symptom Image (JPG/PNG)
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png"
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                className="text-xs text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Comments</label>
              <textarea
                rows={2}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Describe stiffness, warmth, or mobility notes..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            {savedNotice && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {savedNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              {submitting ? 'Submitting...' : 'Save Pain Report'}
            </button>
          </form>
        )}

        <div className={`${user?.role === 'patient' ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Pain Trend History</h2>
            {chartData.length === 0 ? (
              <p className="text-xs text-slate-500">No pain history logged yet.</p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="pain"
                      stroke="#0D9488"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0D9488' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Logged Symptom Reports</h2>
            <div className="divide-y divide-slate-100">
              {reports.map((r) => (
                <div key={r.id} className="py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>
                      Pain {r.painLevel}/10 · {r.location} ({r.timingContext.replace('_', ' ')})
                    </span>
                    <span className="font-mono-tabular text-slate-500">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-slate-600">
                    {[
                      r.swelling && 'Swelling',
                      r.discomfort && 'Discomfort',
                      r.fatigue && 'Fatigue',
                      r.difficultyPerforming && 'Exercise difficulty',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No additional symptoms checked'}
                  </div>
                  {r.comments && <p className="text-slate-700">{r.comments}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
