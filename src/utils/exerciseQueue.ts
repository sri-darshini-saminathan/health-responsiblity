import type { ExercisePlan, FingerExerciseType } from '../types/rehab';

export interface PrescribedExerciseQueueItem {
  queueId: string;
  planId: string;
  title: string;
  exerciseType: FingerExerciseType;
  targetReps: number;
  instructions: string;
  precautions?: string;
}

export type QueueItemStatus = 'pending' | 'completed' | 'missed' | 'skipped';

export interface CompletedExerciseRecord {
  queueId: string;
  planId: string;
  title: string;
  exerciseType: FingerExerciseType;
  targetReps: number;
  completedReps: number;
  durationSeconds: number;
  status: 'completed' | 'skipped';
  completedAt: string;
}

export interface ExerciseProgressStats {
  currentExerciseNumber: number;
  totalExercises: number;
  completedCount: number;
  skippedCount: number;
  remainingCount: number;
  overallProgressPct: number;
  totalValidReps: number;
  totalDurationSeconds: number;
}

export const DEFAULT_EXERCISE_QUEUE_META: Record<
  FingerExerciseType,
  { title: string; guide: string; defaultTarget: number }
> = {
  finger_open_close: {
    title: 'Finger Open and Close',
    guide:
      'Open your palm comfortably wide, then gently close your fingers into a relaxed fist and reopen to complete 1 repetition.',
    defaultTarget: 5,
  },
  finger_spread_close: {
    title: 'Finger Spreading and Closing',
    guide:
      'Hold your palm open toward the camera, spread your fingers apart comfortably, bring them together, and spread again.',
    defaultTarget: 5,
  },
  thumb_fingertip_touch: {
    title: 'Thumb-to-Fingertip Touch',
    guide:
      'Touch your thumb tip sequentially to your Index, Middle, Ring, and Little fingertips. 4 touches complete 1 full round.',
    defaultTarget: 4,
  },
  individual_finger_bend: {
    title: 'Individual Finger Bending & Straightening',
    guide:
      'Keep your hand steady and bend only the selected finger down toward your palm, then straighten back up smoothly.',
    defaultTarget: 5,
  },
};

export function buildPrescribedExerciseQueue(
  activePlans: ExercisePlan[],
  initialExerciseType?: FingerExerciseType
): PrescribedExerciseQueueItem[] {
  if (activePlans.length > 0) {
    return activePlans.map((plan) => ({
      queueId: plan.id,
      planId: plan.id,
      title: plan.title,
      exerciseType: plan.exerciseType,
      targetReps: Math.max(1, plan.targetReps || DEFAULT_EXERCISE_QUEUE_META[plan.exerciseType].defaultTarget),
      instructions: plan.instructions || DEFAULT_EXERCISE_QUEUE_META[plan.exerciseType].guide,
      precautions: plan.precautions,
    }));
  }

  const orderedTypes: FingerExerciseType[] = [
    'finger_open_close',
    'finger_spread_close',
    'thumb_fingertip_touch',
    'individual_finger_bend',
  ];

  // If caller requested a specific starting exercise type with no active plans, keep all 4 in order
  // and let resolveInitialQueueIndex select it cleanly.
  void initialExerciseType;

  return orderedTypes.map((type, idx) => ({
    queueId: `default_${type}_${idx}`,
    planId: '',
    title: DEFAULT_EXERCISE_QUEUE_META[type].title,
    exerciseType: type,
    targetReps: DEFAULT_EXERCISE_QUEUE_META[type].defaultTarget,
    instructions: DEFAULT_EXERCISE_QUEUE_META[type].guide,
  }));
}

export function resolveInitialQueueIndex(
  queue: PrescribedExerciseQueueItem[],
  initialPlanId?: string,
  initialExerciseType?: FingerExerciseType
): number {
  if (queue.length === 0) return 0;
  if (initialPlanId) {
    const byPlan = queue.findIndex((item) => item.planId === initialPlanId || item.queueId === initialPlanId);
    if (byPlan >= 0) return byPlan;
  }
  if (initialExerciseType) {
    const byType = queue.findIndex((item) => item.exerciseType === initialExerciseType);
    if (byType >= 0) return byType;
  }
  return 0;
}

export function findNextPendingExerciseIndex(
  queue: PrescribedExerciseQueueItem[],
  statuses: Record<string, QueueItemStatus>,
  currentIndex: number
): number {
  for (let i = currentIndex + 1; i < queue.length; i++) {
    const st = statuses[queue[i].queueId] || 'pending';
    if (st === 'pending') return i;
  }
  for (let i = 0; i < currentIndex; i++) {
    const st = statuses[queue[i].queueId] || 'pending';
    if (st === 'pending') return i;
  }
  return -1;
}

export function shouldTriggerExerciseCompletion(params: {
  repsCompleted: number;
  targetReps: number;
  confidence: number;
  isTransitioning: boolean;
  allExercisesCompleted: boolean;
  painPaused: boolean;
}): boolean {
  if (params.isTransitioning || params.allExercisesCompleted || params.painPaused) {
    return false;
  }
  if (params.confidence < 0.5) {
    return false;
  }
  return params.repsCompleted >= Math.max(1, params.targetReps);
}

export function computeExerciseProgressStats(
  queue: PrescribedExerciseQueueItem[],
  statuses: Record<string, QueueItemStatus>,
  records: CompletedExerciseRecord[],
  currentIndex: number,
  allCompleted: boolean
): ExerciseProgressStats {
  const totalExercises = queue.length;
  let completedCount = 0;
  let skippedCount = 0;
  for (const item of queue) {
    const st = statuses[item.queueId] || 'pending';
    if (st === 'completed') completedCount += 1;
    else if (st === 'skipped') skippedCount += 1;
  }

  const remainingCount = Math.max(0, totalExercises - completedCount - skippedCount);
  const overallProgressPct =
    totalExercises > 0 ? Math.min(100, Math.round((completedCount / totalExercises) * 100)) : 0;

  const totalValidReps = records.reduce(
    (sum, r) => (r.status === 'completed' ? sum + r.completedReps : sum),
    0
  );
  const totalDurationSeconds = records.reduce((sum, r) => sum + r.durationSeconds, 0);

  const currentExerciseNumber =
    totalExercises === 0
      ? 0
      : allCompleted
      ? totalExercises
      : Math.min(totalExercises, Math.max(1, currentIndex + 1));

  return {
    currentExerciseNumber,
    totalExercises,
    completedCount,
    skippedCount,
    remainingCount,
    overallProgressPct,
    totalValidReps,
    totalDurationSeconds,
  };
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
