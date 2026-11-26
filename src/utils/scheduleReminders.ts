import type {
  ExercisePlan,
  ExerciseSession,
  FoodConfirmation,
  FoodInstructionType,
  FoodScheduleItem,
  GapLog,
  MedicineConfirmation,
  MedicineSchedule,
} from '../types/rehab';

export const DEFAULT_GRACE_PERIOD_MINUTES = 30;
export const GRACE_PERIOD_STORAGE_KEY = 'rehabmate_grace_period_minutes';
export const DEFAULT_EXERCISE_TIME_SLOTS = ['9:00 AM', '11:30 AM', '3:00 PM', '5:30 PM'];

export function getStoredGracePeriodMinutes(): number {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return DEFAULT_GRACE_PERIOD_MINUTES;
  }
  try {
    const raw = window.localStorage.getItem(GRACE_PERIOD_STORAGE_KEY);
    if (!raw) return DEFAULT_GRACE_PERIOD_MINUTES;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 240) {
      return DEFAULT_GRACE_PERIOD_MINUTES;
    }
    return Math.round(parsed);
  } catch {
    return DEFAULT_GRACE_PERIOD_MINUTES;
  }
}

export function setStoredGracePeriodMinutes(minutes: number): number {
  const clamped = Number.isFinite(minutes)
    ? Math.min(240, Math.max(1, Math.round(minutes)))
    : DEFAULT_GRACE_PERIOD_MINUTES;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(GRACE_PERIOD_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }
  return clamped;
}

export type UnifiedActivityStatus =
  | 'upcoming'
  | 'pending'
  | 'completed'
  | 'missed'
  | 'skipped';

export interface DailyTimelineEntry {
  key: string;
  kind: 'food' | 'medicine' | 'exercise';
  scheduleId: string;
  confirmationId?: string;
  title: string;
  subtitle: string;
  scheduledTime: string;
  effectiveTimeLabel?: string;
  minutesSinceMidnight: number;
  status: UnifiedActivityStatus;
  rawStatus: string;
  confirmedAt?: string;
  foodInstructionText?: string;
  relatedMeal?: string;
  specialInstructions?: string;
  dosage?: string;
  numberOfTablets?: string;
  exerciseType?: ExercisePlan['exerciseType'];
  targetReps?: number;
  frequency?: string;
  verifiedByDoctorName?: string;
  snoozedUntil?: string;
  reason?: string;
}

export interface DailyProgressSummary {
  totalFoodReminders: number;
  completedFoodReminders: number;
  totalApprovedMedicineReminders: number;
  completedMedicineReminders: number;
  upcomingReminders: number;
  pendingReminders: number;
  missedReminders: number;
  skippedReminders: number;
}

export interface SmartReminderPopupItem {
  dedupKey: string;
  kind: 'food' | 'medicine';
  confirmationId: string;
  scheduleId: string;
  title: string;
  message: string;
  detailLine: string;
  scheduledTime: string;
  reminderDate: string;
}

export const DEFAULT_DEMO_FOOD_ITEMS: Array<{
  mealName: string;
  scheduledTime: string;
  reminderMessage: string;
}> = [
  { mealName: 'Wake-up water', scheduledTime: '6:30 AM', reminderMessage: 'Drink a glass of water' },
  { mealName: 'Breakfast', scheduledTime: '8:00 AM', reminderMessage: 'Time for breakfast' },
  { mealName: 'Mid-morning snack', scheduledTime: '10:30 AM', reminderMessage: 'Have a healthy snack' },
  { mealName: 'Lunch', scheduledTime: '1:00 PM', reminderMessage: 'Time for lunch' },
  { mealName: 'Evening snack', scheduledTime: '4:30 PM', reminderMessage: 'Have an evening snack' },
  { mealName: 'Dinner', scheduledTime: '7:30 PM', reminderMessage: 'Time for dinner' },
  { mealName: 'Bedtime', scheduledTime: '9:30 PM', reminderMessage: 'Prepare for sleep' },
];

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMinutesSinceMidnight(date: Date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function parseTimeToMinutes(rawTime?: string | null): number | null {
  if (!rawTime) return null;
  const trimmed = rawTime.trim();
  const ampmMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = Number(ampmMatch[2]);
    const period = ampmMatch[3].toUpperCase();
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (period === 'AM') {
      if (hour === 12) hour = 0;
    } else if (hour !== 12) {
      hour += 12;
    }
    return hour * 60 + minute;
  }

  const h24Match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (h24Match) {
    const hour = Number(h24Match[1]);
    const minute = Number(h24Match[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return hour * 60 + minute;
  }

  return null;
}

export function formatMinutesTo12Hour(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function normalizeScheduleTime(rawTime: string): string | null {
  const mins = parseTimeToMinutes(rawTime);
  if (mins === null) return null;
  return formatMinutesTo12Hour(mins);
}

export function isMedicineScheduleApproved(med: MedicineSchedule): boolean {
  if (!med.verified) return false;
  if (med.approvalStatus === 'pending_doctor' || med.approvalStatus === 'rejected') return false;
  return true;
}

export function isMedicineActiveOnDate(med: MedicineSchedule, localDate: string): boolean {
  if (!isMedicineScheduleApproved(med)) return false;
  if (med.startDate && localDate < med.startDate) return false;
  if (med.endDate && localDate > med.endDate) return false;
  return true;
}

export function formatFoodInstructionLabel(
  foodInstruction?: FoodInstructionType,
  relatedMeal?: string
): string {
  const mealSuffix = relatedMeal?.trim() ? ` (${relatedMeal.trim()})` : '';
  switch (foodInstruction) {
    case 'before_food':
      return `Before food${mealSuffix}`;
    case 'after_food':
      return `After food${mealSuffix}`;
    case 'with_food':
      return `With food${mealSuffix}`;
    case 'independent':
      return 'Independent of food';
    case 'awaiting_doctor':
    default:
      return 'Awaiting doctor instructions';
  }
}

export function getNextMedicineReminderLabel(
  med: MedicineSchedule,
  now: Date = new Date()
): string {
  if (!isMedicineScheduleApproved(med)) {
    return 'Awaiting doctor approval';
  }
  const mins = parseTimeToMinutes(med.timing);
  if (mins === null) {
    return 'Awaiting scheduled time';
  }
  const todayKey = getLocalDateKey(now);
  const nowMins = getLocalMinutesSinceMidnight(now);

  if (med.startDate && todayKey < med.startDate) {
    return `${med.startDate} at ${formatMinutesTo12Hour(mins)}`;
  }
  if (med.endDate && todayKey > med.endDate) {
    return 'Schedule ended';
  }
  if (mins >= nowMins) {
    return `Today at ${formatMinutesTo12Hour(mins)}`;
  }
  const tomorrow = new Date(now.getTime() + 86400000);
  const tomorrowKey = getLocalDateKey(tomorrow);
  if (med.endDate && tomorrowKey > med.endDate) {
    return 'Final day completed or passed';
  }
  return `Tomorrow at ${formatMinutesTo12Hour(mins)}`;
}

export function resolveScheduledActivityStatus(params: {
  persistedStatus?: string | null;
  scheduledTime?: string | null;
  reminderDate?: string | null;
  snoozedUntil?: string | null;
  now?: Date;
  gracePeriodMinutes?: number;
}): UnifiedActivityStatus {
  const raw = (params.persistedStatus || 'pending').toLowerCase();

  // 1. Completed stays COMPLETED forever (never auto-downgrade to missed)
  if (raw === 'completed' || raw === 'taken') {
    return 'completed';
  }

  // 2. Intentionally skipped stays SKIPPED
  if (raw === 'skipped') {
    return 'skipped';
  }

  // 3. Explicitly marked missed or incomplete/paused without completion
  if (raw === 'missed' || raw === 'incomplete' || raw === 'paused_pain') {
    return 'missed';
  }

  const now = params.now || new Date();
  const nowMs = now.getTime();
  const graceMinutes =
    params.gracePeriodMinutes !== undefined
      ? Math.max(0, params.gracePeriodMinutes)
      : getStoredGracePeriodMinutes();
  const graceMs = graceMinutes * 60_000;

  // 4. Remind Me Later reschedules into the future without marking completed or missed
  if (params.snoozedUntil) {
    const snoozeMs = Date.parse(params.snoozedUntil);
    if (!Number.isNaN(snoozeMs)) {
      if (nowMs < snoozeMs) {
        return 'upcoming';
      }
      if (nowMs < snoozeMs + graceMs) {
        return 'pending';
      }
      return 'missed';
    }
  }

  // 5. Compare scheduled date and time in patient local timezone
  const todayKey = getLocalDateKey(now);
  const dateKey = params.reminderDate || todayKey;

  if (dateKey < todayKey) {
    return 'missed';
  }
  if (dateKey > todayKey) {
    return 'upcoming';
  }

  const scheduledMinutes = parseTimeToMinutes(params.scheduledTime);
  if (scheduledMinutes === null) {
    return 'pending';
  }

  const scheduledDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    Math.floor(scheduledMinutes / 60),
    scheduledMinutes % 60,
    0,
    0
  );
  const scheduledMs = scheduledDate.getTime();

  // Before scheduled time -> UPCOMING
  if (nowMs < scheduledMs) {
    return 'upcoming';
  }
  // Scheduled time arrived, within configurable grace period -> PENDING
  if (nowMs < scheduledMs + graceMs) {
    return 'pending';
  }
  // Scheduled time + grace period elapsed without completion -> MISSED
  return 'missed';
}

export function resolveExerciseSessionActivityStatus(
  sessionStatus: ExerciseSession['status']
): UnifiedActivityStatus {
  if (sessionStatus === 'completed') return 'completed';
  if (sessionStatus === 'skipped') return 'skipped';
  return 'missed';
}

export function getEffectiveExerciseScheduledTime(
  plan: ExercisePlan,
  index: number = 0
): string {
  const normalized = plan.scheduledTime ? normalizeScheduleTime(plan.scheduledTime) : null;
  if (normalized) return normalized;
  return DEFAULT_EXERCISE_TIME_SLOTS[index % DEFAULT_EXERCISE_TIME_SLOTS.length];
}

export function resolveExercisePlanDailyStatus(params: {
  plan: ExercisePlan;
  sessions: ExerciseSession[];
  gapLogs?: GapLog[];
  localDate?: string;
  now?: Date;
  gracePeriodMinutes?: number;
  fallbackScheduledTime?: string;
}): { status: UnifiedActivityStatus; completedAt?: string } {
  const now = params.now || new Date();
  const dateKey = params.localDate || getLocalDateKey(now);

  const matchingToday = params.sessions.filter((s) => {
    const sessionDate = getLocalDateKey(new Date(s.endedAt || s.createdAt));
    if (sessionDate !== dateKey) return false;
    if (s.planId) return s.planId === params.plan.id;
    return (
      s.exerciseType === params.plan.exerciseType &&
      s.exerciseName.toLowerCase() === params.plan.title.toLowerCase()
    );
  });

  // 1. Completed today takes precedence and never degrades to missed
  const completedSession = matchingToday.find((s) => s.status === 'completed');
  if (completedSession) {
    return {
      status: 'completed',
      completedAt: completedSession.endedAt || completedSession.createdAt,
    };
  }

  // 2. Skipped today
  const skippedSession = matchingToday.find((s) => s.status === 'skipped');
  if (skippedSession) {
    return {
      status: 'skipped',
      completedAt: skippedSession.endedAt || skippedSession.createdAt,
    };
  }

  // 3. Rescheduled today via "Remind Me Later"
  if (params.plan.snoozedUntil) {
    const snoozeDate = new Date(params.plan.snoozedUntil);
    if (!Number.isNaN(snoozeDate.getTime()) && getLocalDateKey(snoozeDate) === dateKey) {
      return {
        status: resolveScheduledActivityStatus({
          persistedStatus: 'pending',
          scheduledTime: params.plan.scheduledTime || params.fallbackScheduledTime,
          reminderDate: dateKey,
          snoozedUntil: params.plan.snoozedUntil,
          now,
          gracePeriodMinutes: params.gracePeriodMinutes,
        }),
      };
    }
  }

  // 4. Missed if gap logged today for this exercise
  const missedGap = (params.gapLogs || []).some(
    (g) =>
      g.missedDate === dateKey &&
      g.missedItemType === 'exercise' &&
      g.missedItemTitle.toLowerCase().includes(params.plan.title.toLowerCase())
  );
  if (missedGap) {
    return { status: 'missed' };
  }

  // 5. Evaluate scheduled time + grace period
  const effectiveTime = params.plan.scheduledTime || params.fallbackScheduledTime;
  if (effectiveTime) {
    const timedStatus = resolveScheduledActivityStatus({
      persistedStatus: 'pending',
      scheduledTime: effectiveTime,
      reminderDate: dateKey,
      now,
      gracePeriodMinutes: params.gracePeriodMinutes,
    });
    return { status: timedStatus };
  }

  return { status: 'pending' };
}

export function getUnifiedStatusBadgeStyle(status: UnifiedActivityStatus): {
  label: 'UPCOMING' | 'PENDING' | 'COMPLETED' | 'MISSED' | 'SKIPPED';
  badgeClass: string;
  rowClass: string;
} {
  switch (status) {
    case 'upcoming':
      return {
        label: 'UPCOMING',
        badgeClass: 'bg-sky-100 text-sky-800',
        rowClass: 'bg-sky-50/50 border-sky-200',
      };
    case 'completed':
      return {
        label: 'COMPLETED',
        badgeClass: 'bg-emerald-100 text-emerald-800',
        rowClass: 'bg-emerald-50/70 border-emerald-200',
      };
    case 'missed':
      return {
        label: 'MISSED',
        badgeClass: 'bg-red-100 text-red-800',
        rowClass: 'bg-red-50/60 border-red-200',
      };
    case 'skipped':
      return {
        label: 'SKIPPED',
        badgeClass: 'bg-slate-200 text-slate-700',
        rowClass: 'bg-slate-50 border-slate-200',
      };
    case 'pending':
    default:
      return {
        label: 'PENDING',
        badgeClass: 'bg-amber-100 text-amber-900',
        rowClass: 'bg-amber-50/60 border-amber-200',
      };
  }
}

export function buildChronologicalDailyTimeline(params: {
  foodSchedules: FoodScheduleItem[];
  foodConfirmations: FoodConfirmation[];
  medicineSchedules: MedicineSchedule[];
  medicineConfirmations: MedicineConfirmation[];
  exercisePlans?: ExercisePlan[];
  exerciseSessions?: ExerciseSession[];
  gapLogs?: GapLog[];
  localDate?: string;
  now?: Date;
  gracePeriodMinutes?: number;
}): DailyTimelineEntry[] {
  const now = params.now || new Date();
  const dateKey = params.localDate || getLocalDateKey(now);
  const nowMs = now.getTime();
  const entries: DailyTimelineEntry[] = [];

  for (const food of params.foodSchedules) {
    if (!food.active) continue;
    const mins = parseTimeToMinutes(food.scheduledTime);
    if (mins === null) continue;
    const conf = params.foodConfirmations.find(
      (c) => c.foodScheduleId === food.id && c.reminderDate === dateKey
    );
    const rawStatus = conf?.status || 'pending';
    const status = resolveScheduledActivityStatus({
      persistedStatus: rawStatus,
      scheduledTime: food.scheduledTime,
      reminderDate: dateKey,
      snoozedUntil: conf?.snoozedUntil,
      now,
      gracePeriodMinutes: params.gracePeriodMinutes,
    });

    let sortMinutes = mins;
    let effectiveTimeLabel: string | undefined;
    if ((status === 'upcoming' || status === 'pending') && conf?.snoozedUntil) {
      const snoozeMs = Date.parse(conf.snoozedUntil);
      if (!Number.isNaN(snoozeMs)) {
        const snoozeDate = new Date(snoozeMs);
        if (getLocalDateKey(snoozeDate) === dateKey) {
          const snoozeMins = getLocalMinutesSinceMidnight(snoozeDate);
          sortMinutes = snoozeMins;
          effectiveTimeLabel = formatMinutesTo12Hour(snoozeMins);
        }
      }
    }

    entries.push({
      key: `food_${food.id}`,
      kind: 'food',
      scheduleId: food.id,
      confirmationId: conf?.id,
      title: food.mealName,
      subtitle: food.reminderMessage,
      scheduledTime: formatMinutesTo12Hour(mins),
      effectiveTimeLabel,
      minutesSinceMidnight: sortMinutes,
      status,
      rawStatus,
      confirmedAt: conf?.confirmedAt,
      snoozedUntil: conf?.snoozedUntil,
      reason: conf?.reason,
    });
  }

  for (const med of params.medicineSchedules) {
    if (!isMedicineActiveOnDate(med, dateKey)) continue;
    const mins = parseTimeToMinutes(med.timing);
    if (mins === null) continue;
    const conf = params.medicineConfirmations.find(
      (c) => c.scheduleId === med.id && c.reminderDate === dateKey
    );
    const rawStatus = conf?.status || 'pending';
    const status = resolveScheduledActivityStatus({
      persistedStatus: rawStatus,
      scheduledTime: med.timing,
      reminderDate: dateKey,
      snoozedUntil: conf?.snoozedUntil,
      now,
      gracePeriodMinutes: params.gracePeriodMinutes,
    });
    const foodText = formatFoodInstructionLabel(med.foodInstruction, med.relatedMeal);

    let sortMinutes = mins;
    let effectiveTimeLabel: string | undefined;
    if ((status === 'upcoming' || status === 'pending') && conf?.snoozedUntil) {
      const snoozeMs = Date.parse(conf.snoozedUntil);
      if (!Number.isNaN(snoozeMs)) {
        const snoozeDate = new Date(snoozeMs);
        if (getLocalDateKey(snoozeDate) === dateKey) {
          const snoozeMins = getLocalMinutesSinceMidnight(snoozeDate);
          sortMinutes = snoozeMins;
          effectiveTimeLabel = formatMinutesTo12Hour(snoozeMins);
        }
      }
    }

    entries.push({
      key: `med_${med.id}`,
      kind: 'medicine',
      scheduleId: med.id,
      confirmationId: conf?.id,
      title: med.medicineName,
      subtitle: `${med.dosage}${med.numberOfTablets ? ` · ${med.numberOfTablets}` : ''} · ${foodText}`,
      scheduledTime: formatMinutesTo12Hour(mins),
      effectiveTimeLabel,
      minutesSinceMidnight: sortMinutes,
      status,
      rawStatus,
      confirmedAt: conf?.confirmedAt,
      foodInstructionText: foodText,
      relatedMeal: med.relatedMeal,
      specialInstructions: med.specialInstructions || med.notes,
      dosage: med.dosage,
      numberOfTablets: med.numberOfTablets,
      snoozedUntil: conf?.snoozedUntil,
      reason: conf?.reason,
    });
  }

  const activeExercises = (params.exercisePlans || []).filter((p) => p.status === 'active');
  activeExercises.forEach((plan, index) => {
    const effectiveScheduled = getEffectiveExerciseScheduledTime(plan, index);
    const mins = parseTimeToMinutes(effectiveScheduled);
    if (mins === null) return;

    const resolved = resolveExercisePlanDailyStatus({
      plan,
      sessions: params.exerciseSessions || [],
      gapLogs: params.gapLogs,
      localDate: dateKey,
      now,
      gracePeriodMinutes: params.gracePeriodMinutes,
      fallbackScheduledTime: effectiveScheduled,
    });

    let sortMinutes = mins;
    let effectiveTimeLabel: string | undefined;
    if ((resolved.status === 'upcoming' || resolved.status === 'pending') && plan.snoozedUntil) {
      const snoozeMs = Date.parse(plan.snoozedUntil);
      if (!Number.isNaN(snoozeMs)) {
        const snoozeDate = new Date(snoozeMs);
        if (getLocalDateKey(snoozeDate) === dateKey) {
          const snoozeMins = getLocalMinutesSinceMidnight(snoozeDate);
          sortMinutes = snoozeMins;
          effectiveTimeLabel = formatMinutesTo12Hour(snoozeMins);
        }
      }
    }

    entries.push({
      key: `exercise_${plan.id}`,
      kind: 'exercise',
      scheduleId: plan.id,
      title: plan.title,
      subtitle: `${plan.targetReps} reps · ${plan.frequency} · ${plan.durationMinutes} min`,
      scheduledTime: effectiveScheduled,
      effectiveTimeLabel,
      minutesSinceMidnight: sortMinutes,
      status: resolved.status,
      rawStatus: resolved.status,
      confirmedAt: resolved.completedAt,
      specialInstructions: plan.instructions,
      exerciseType: plan.exerciseType,
      targetReps: plan.targetReps,
      frequency: plan.frequency,
      verifiedByDoctorName: plan.verifiedByDoctorName,
      snoozedUntil: plan.snoozedUntil,
    });
  });

  // Sort chronologically; preserve stable order on ties
  entries.sort((a, b) => a.minutesSinceMidnight - b.minutesSinceMidnight);
  void nowMs;
  return entries;
}

export function computeDailyProgressSummary(
  timeline: DailyTimelineEntry[]
): DailyProgressSummary {
  const foodItems = timeline.filter((t) => t.kind === 'food');
  const medItems = timeline.filter((t) => t.kind === 'medicine');

  const completedFoodReminders = foodItems.filter((t) => t.status === 'completed').length;
  const completedMedicineReminders = medItems.filter((t) => t.status === 'completed').length;
  const upcomingReminders = timeline.filter((t) => t.status === 'upcoming').length;
  const pendingReminders = timeline.filter((t) => t.status === 'pending').length;
  const missedReminders = timeline.filter((t) => t.status === 'missed').length;
  const skippedReminders = timeline.filter((t) => t.status === 'skipped').length;

  return {
    totalFoodReminders: foodItems.length,
    completedFoodReminders,
    totalApprovedMedicineReminders: medItems.length,
    completedMedicineReminders,
    upcomingReminders,
    pendingReminders,
    missedReminders,
    skippedReminders,
  };
}

export function buildSmartNotificationContent(entry: DailyTimelineEntry): {
  title: string;
  message: string;
  detailLine: string;
} {
  if (entry.kind === 'food') {
    const lowerMeal = entry.title.toLowerCase();
    const message = lowerMeal.includes('breakfast')
      ? 'Good Morning! It is time for breakfast.'
      : entry.subtitle || `It is time for ${entry.title}.`;
    return {
      title: `${entry.title} Reminder (${entry.scheduledTime})`,
      message,
      detailLine: entry.subtitle,
    };
  }

  let message = 'Reminder: Your doctor-approved medicine is scheduled now.';
  if (
    entry.relatedMeal &&
    entry.foodInstructionText &&
    !entry.foodInstructionText.startsWith('Awaiting') &&
    !entry.foodInstructionText.startsWith('Independent')
  ) {
    const prep = entry.foodInstructionText.toLowerCase().startsWith('before')
      ? 'before'
      : entry.foodInstructionText.toLowerCase().startsWith('with')
      ? 'with'
      : 'after';
    message = `Your medicine is scheduled ${prep} ${entry.relatedMeal.toLowerCase()}. Please follow your doctor's instructions.`;
  }

  return {
    title: `Medicine Reminder: ${entry.title} (${entry.scheduledTime})`,
    message,
    detailLine: `${entry.dosage || ''}${entry.numberOfTablets ? ` · ${entry.numberOfTablets}` : ''} · ${entry.foodInstructionText || ''}`,
  };
}

export function findDueSmartNotifications(params: {
  timeline: DailyTimelineEntry[];
  now?: Date;
  deliveredKeys: Set<string>;
  localDate?: string;
}): SmartReminderPopupItem[] {
  const now = params.now || new Date();
  const dateKey = params.localDate || getLocalDateKey(now);
  const nowMinutes = getLocalMinutesSinceMidnight(now);
  const nowMs = now.getTime();
  const due: SmartReminderPopupItem[] = [];

  for (const entry of params.timeline) {
    if (entry.kind === 'exercise' || !entry.confirmationId) continue;
    if (
      entry.status === 'upcoming' ||
      entry.status === 'completed' ||
      entry.status === 'skipped'
    ) {
      continue;
    }
    if (entry.status === 'missed' && entry.rawStatus === 'missed') continue;

    // Respect snooze ("Remind me later") until snoozedUntil passes
    if (entry.snoozedUntil) {
      const snoozeMs = Date.parse(entry.snoozedUntil);
      if (!Number.isNaN(snoozeMs) && nowMs < snoozeMs) {
        continue;
      }
    }

    // Trigger once scheduled time has arrived today
    const origMins = parseTimeToMinutes(entry.scheduledTime) ?? entry.minutesSinceMidnight;
    if (nowMinutes < origMins) continue;

    const snoozeTag = entry.snoozedUntil || 'initial';
    const dedupKey = `${dateKey}:${entry.kind}:${entry.scheduleId}:${entry.scheduledTime}:${snoozeTag}`;
    if (params.deliveredKeys.has(dedupKey)) continue;

    const copy = buildSmartNotificationContent(entry);
    due.push({
      dedupKey,
      kind: entry.kind,
      confirmationId: entry.confirmationId,
      scheduleId: entry.scheduleId,
      title: copy.title,
      message: copy.message,
      detailLine: copy.detailLine,
      scheduledTime: entry.scheduledTime,
      reminderDate: dateKey,
    });
  }

  return due;
}
