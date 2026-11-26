import type { FingerExerciseType } from '../types/rehab';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

// Anatomical 21-point hand skeleton connections
export const HAND_SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Palm arch & wrist base
  [0, 1],
  [0, 5],
  [0, 9],
  [0, 13],
  [0, 17],
  [5, 9],
  [9, 13],
  [13, 17],
  // Thumb
  [1, 2],
  [2, 3],
  [3, 4],
  // Index
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring
  [13, 14],
  [14, 15],
  [15, 16],
  // Little
  [17, 18],
  [18, 19],
  [19, 20],
];

export type FeedbackColorState = 'green' | 'orange' | 'red' | 'grey';

export interface ExerciseThresholds {
  openRatioMin: number;
  closeRatioMax: number;
  spreadRatioMin: number;
  togetherRatioMax: number;
  touchDistMax: number;
  touchReleaseMin: number;
  straightAngleMin: number;
  bentAngleMax: number;
}

export const DEFAULT_EXERCISE_THRESHOLDS: ExerciseThresholds = {
  openRatioMin: 1.52,
  closeRatioMax: 1.05,
  spreadRatioMin: 0.98,
  togetherRatioMax: 0.56,
  touchDistMax: 0.32,
  touchReleaseMin: 0.52,
  straightAngleMin: 152,
  bentAngleMax: 108,
};

export interface ExerciseTrackerState {
  phase: string;
  repsCompleted: number;
  subStepIndex: number; // used for thumb-to-fingertip sequence (0=index,1=middle,2=ring,3=little)
  lastRepTimestamp: number;
  feedbackState: FeedbackColorState;
  feedbackMessage: string;
  liveMetricLabel: string;
  liveMetricValue: number;
  avgSpreadSamples: number[];
  avgFlexionSamples: number[];
}

export function createInitialTrackerState(exerciseType: FingerExerciseType): ExerciseTrackerState {
  const initialPhase =
    exerciseType === 'finger_open_close'
      ? 'WAIT_OPEN'
      : exerciseType === 'finger_spread_close'
      ? 'WAIT_SPREAD'
      : exerciseType === 'thumb_fingertip_touch'
      ? 'WAIT_TOUCH'
      : 'WAIT_STRAIGHT';

  return {
    phase: initialPhase,
    repsCompleted: 0,
    subStepIndex: 0,
    lastRepTimestamp: 0,
    feedbackState: 'grey',
    feedbackMessage: 'Show your hand comfortably inside the camera frame.',
    liveMetricLabel: 'Tracking',
    liveMetricValue: 0,
    avgSpreadSamples: [],
    avgFlexionSamples: [],
  };
}

export function distance2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function jointAngleDeg(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 < 1e-5 || mag2 < 1e-5) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function isHandInsideFrame(landmarks: NormalizedLandmark[]): boolean {
  const margin = 0.03;
  let outOfBounds = 0;
  for (const lm of landmarks) {
    if (lm.x < margin || lm.x > 1 - margin || lm.y < margin || lm.y > 1 - margin) {
      outOfBounds++;
    }
  }
  return outOfBounds <= 2;
}

export function evaluateHandExerciseFrame(
  landmarks: NormalizedLandmark[],
  exerciseType: FingerExerciseType,
  prev: ExerciseTrackerState,
  thresholds: ExerciseThresholds = DEFAULT_EXERCISE_THRESHOLDS,
  selectedFinger: 'index' | 'middle' | 'ring' | 'little' = 'index',
  nowMs: number = performance.now()
): ExerciseTrackerState {
  if (!landmarks || landmarks.length < 21) {
    return {
      ...prev,
      feedbackState: 'grey',
      feedbackMessage: 'Hand not detected.',
    };
  }

  const palmScale = Math.max(0.05, distance2D(landmarks[0], landmarks[9]));

  if (!isHandInsideFrame(landmarks)) {
    return {
      ...prev,
      feedbackState: 'red',
      feedbackMessage: 'Keep your hand inside the camera frame.',
    };
  }

  // Cooldown guard (450ms) to prevent duplicate counting on jitter
  const canCountRep = nowMs - prev.lastRepTimestamp > 450;

  if (exerciseType === 'finger_open_close') {
    const tipIndices = [8, 12, 16, 20];
    const avgTipToWrist =
      tipIndices.reduce((sum, idx) => sum + distance2D(landmarks[0], landmarks[idx]), 0) / tipIndices.length;
    const ratio = Number((avgTipToWrist / palmScale).toFixed(2));
    const avgFlex = Math.round(
      (jointAngleDeg(landmarks[5], landmarks[6], landmarks[7]) +
        jointAngleDeg(landmarks[9], landmarks[10], landmarks[11])) /
        2
    );

    let { phase, repsCompleted, lastRepTimestamp } = prev;
    let feedbackState: FeedbackColorState = 'orange';
    let feedbackMessage = 'Open your fingers further within your comfortable range.';

    if (phase === 'WAIT_OPEN') {
      if (ratio >= thresholds.openRatioMin) {
        phase = 'READY_TO_CLOSE';
        feedbackState = 'green';
        feedbackMessage = 'Good palm opening! Now gently close your fingers.';
      } else if (ratio < thresholds.closeRatioMax) {
        feedbackState = 'orange';
        feedbackMessage = 'Open your fingers further within your comfortable range.';
      }
    } else if (phase === 'READY_TO_CLOSE') {
      if (ratio <= thresholds.closeRatioMax) {
        phase = 'READY_TO_REOPEN';
        feedbackState = 'green';
        feedbackMessage = 'Good gentle close! Open your palm to complete the cycle.';
      } else if (ratio >= thresholds.openRatioMin) {
        feedbackState = 'green';
        feedbackMessage = 'Palm open detected. Gently curl your fingers inward.';
      } else {
        feedbackState = 'orange';
        feedbackMessage = 'Continue closing your fingers comfortably.';
      }
    } else if (phase === 'READY_TO_REOPEN') {
      if (ratio >= thresholds.openRatioMin && canCountRep) {
        repsCompleted += 1;
        lastRepTimestamp = nowMs;
        phase = 'READY_TO_CLOSE';
        feedbackState = 'green';
        feedbackMessage = 'Repetition completed. Good movement!';
      } else {
        feedbackState = 'orange';
        feedbackMessage = 'Extend your fingers back open smoothly.';
      }
    }

    return {
      ...prev,
      phase,
      repsCompleted,
      lastRepTimestamp,
      feedbackState,
      feedbackMessage,
      liveMetricLabel: 'Open Ratio',
      liveMetricValue: ratio,
      avgSpreadSamples: [...prev.avgSpreadSamples.slice(-59), ratio],
      avgFlexionSamples: [...prev.avgFlexionSamples.slice(-59), avgFlex],
    };
  }

  if (exerciseType === 'finger_spread_close') {
    const spreadSum =
      distance2D(landmarks[8], landmarks[12]) +
      distance2D(landmarks[12], landmarks[16]) +
      distance2D(landmarks[16], landmarks[20]);
    const spreadRatio = Number((spreadSum / palmScale).toFixed(2));

    // Verify hand is relatively open so spread makes sense
    const avgExt =
      (distance2D(landmarks[0], landmarks[8]) + distance2D(landmarks[0], landmarks[12])) / (2 * palmScale);

    let { phase, repsCompleted, lastRepTimestamp } = prev;
    let feedbackState: FeedbackColorState = 'orange';
    let feedbackMessage = 'Spread your fingers apart comfortably.';

    if (avgExt < 1.2) {
      return {
        ...prev,
        feedbackState: 'red',
        feedbackMessage: 'Hold your palm open before spreading your fingers.',
        liveMetricLabel: 'Spread Ratio',
        liveMetricValue: spreadRatio,
      };
    }

    if (phase === 'WAIT_SPREAD') {
      if (spreadRatio >= thresholds.spreadRatioMin) {
        phase = 'READY_TO_TOGETHER';
        feedbackState = 'green';
        feedbackMessage = 'Good finger spread! Now bring your fingers together.';
      } else {
        feedbackState = 'orange';
        feedbackMessage = 'Spread your fingers slightly wider within comfort.';
      }
    } else if (phase === 'READY_TO_TOGETHER') {
      if (spreadRatio <= thresholds.togetherRatioMax) {
        phase = 'READY_TO_RESPREAD';
        feedbackState = 'green';
        feedbackMessage = 'Fingers together! Spread apart once more to complete cycle.';
      } else if (spreadRatio >= thresholds.spreadRatioMin) {
        feedbackState = 'green';
        feedbackMessage = 'Wide spread held. Gently bring fingers side-by-side.';
      } else {
        feedbackState = 'orange';
        feedbackMessage = 'Bring your fingers closer together.';
      }
    } else if (phase === 'READY_TO_RESPREAD') {
      if (spreadRatio >= thresholds.spreadRatioMin && canCountRep) {
        repsCompleted += 1;
        lastRepTimestamp = nowMs;
        phase = 'READY_TO_TOGETHER';
        feedbackState = 'green';
        feedbackMessage = 'Repetition completed. Good movement!';
      } else {
        feedbackState = 'orange';
        feedbackMessage = 'Fan your fingers apart comfortably.';
      }
    }

    return {
      ...prev,
      phase,
      repsCompleted,
      lastRepTimestamp,
      feedbackState,
      feedbackMessage,
      liveMetricLabel: 'Spread Ratio',
      liveMetricValue: spreadRatio,
      avgSpreadSamples: [...prev.avgSpreadSamples.slice(-59), spreadRatio],
    };
  }

  if (exerciseType === 'thumb_fingertip_touch') {
    const targets: Array<{ name: string; tipIdx: number }> = [
      { name: 'Index', tipIdx: 8 },
      { name: 'Middle', tipIdx: 12 },
      { name: 'Ring', tipIdx: 16 },
      { name: 'Little', tipIdx: 20 },
    ];
    const currentTarget = targets[prev.subStepIndex % 4];
    const touchDist = Number((distance2D(landmarks[4], landmarks[currentTarget.tipIdx]) / palmScale).toFixed(2));

    let { phase, repsCompleted, subStepIndex, lastRepTimestamp } = prev;
    let feedbackState: FeedbackColorState = 'orange';
    let feedbackMessage = `Touch your thumb to your ${currentTarget.name} fingertip.`;

    if (phase === 'WAIT_TOUCH') {
      if (touchDist <= thresholds.touchDistMax && canCountRep) {
        phase = 'WAIT_RELEASE';
        repsCompleted += 1;
        lastRepTimestamp = nowMs;
        feedbackState = 'green';
        feedbackMessage = `${currentTarget.name} fingertip touch completed! Release gently.`;
      } else if (touchDist < thresholds.touchReleaseMin) {
        feedbackState = 'orange';
        feedbackMessage = `Almost there—bring thumb closer to ${currentTarget.name} fingertip.`;
      }
    } else if (phase === 'WAIT_RELEASE') {
      if (touchDist >= thresholds.touchReleaseMin) {
        subStepIndex = (subStepIndex + 1) % 4;
        phase = 'WAIT_TOUCH';
        const nextTarget = targets[subStepIndex];
        feedbackState = 'green';
        feedbackMessage = `Good! Now touch thumb to ${nextTarget.name} fingertip.`;
      } else {
        feedbackState = 'green';
        feedbackMessage = `Touch registered! Open thumb away before next finger.`;
      }
    }

    return {
      ...prev,
      phase,
      repsCompleted,
      subStepIndex,
      lastRepTimestamp,
      feedbackState,
      feedbackMessage,
      liveMetricLabel: `${currentTarget.name} Dist`,
      liveMetricValue: touchDist,
      avgSpreadSamples: [...prev.avgSpreadSamples.slice(-59), touchDist],
    };
  }

  // Exercise 4: Individual Finger Bending & Straightening
  const fingerJoints: Record<'index' | 'middle' | 'ring' | 'little', [number, number, number]> = {
    index: [5, 6, 7],
    middle: [9, 10, 11],
    ring: [13, 14, 15],
    little: [17, 18, 19],
  };
  const [mcp, pip, dip] = fingerJoints[selectedFinger];
  const activeAngle = Math.round(jointAngleDeg(landmarks[mcp], landmarks[pip], landmarks[dip]));

  // Check if other fingers are staying relatively straight (gentle isolation check)
  const otherFingerKeys = (['index', 'middle', 'ring', 'little'] as const).filter((k) => k !== selectedFinger);
  const otherBentCount = otherFingerKeys.filter((k) => {
    const [oMcp, oPip, oDip] = fingerJoints[k];
    return jointAngleDeg(landmarks[oMcp], landmarks[oPip], landmarks[oDip]) < 115;
  }).length;

  let { phase, repsCompleted, lastRepTimestamp } = prev;
  let feedbackState: FeedbackColorState = 'orange';
  let feedbackMessage = `Try moving your ${selectedFinger} finger separately.`;

  if (otherBentCount >= 2 && phase !== 'WAIT_STRAIGHT') {
    feedbackState = 'orange';
    feedbackMessage = `Try moving your ${selectedFinger} finger separately while keeping other fingers relaxed.`;
  } else if (phase === 'WAIT_STRAIGHT') {
    if (activeAngle >= thresholds.straightAngleMin) {
      phase = 'READY_TO_BEND';
      feedbackState = 'green';
      feedbackMessage = `${selectedFinger} finger straight! Gently bend it downward.`;
    } else {
      feedbackState = 'orange';
      feedbackMessage = `Straighten your ${selectedFinger} finger comfortably to begin.`;
    }
  } else if (phase === 'READY_TO_BEND') {
    if (activeAngle <= thresholds.bentAngleMax) {
      phase = 'READY_TO_EXTEND';
      feedbackState = 'green';
      feedbackMessage = `Good bend! Now straighten your ${selectedFinger} finger back up.`;
    } else if (activeAngle >= thresholds.straightAngleMin) {
      feedbackState = 'green';
      feedbackMessage = `Slowly bend your ${selectedFinger} finger.`;
    } else {
      feedbackState = 'orange';
      feedbackMessage = `Bend your ${selectedFinger} finger a bit more within comfort.`;
    }
  } else if (phase === 'READY_TO_EXTEND') {
    if (activeAngle >= thresholds.straightAngleMin && canCountRep) {
      repsCompleted += 1;
      lastRepTimestamp = nowMs;
      phase = 'READY_TO_BEND';
      feedbackState = 'green';
      feedbackMessage = 'Repetition completed. Good movement!';
    } else {
      feedbackState = 'orange';
      feedbackMessage = `Straighten your ${selectedFinger} finger back to starting position.`;
    }
  }

  return {
    ...prev,
    phase,
    repsCompleted,
    lastRepTimestamp,
    feedbackState,
    feedbackMessage,
    liveMetricLabel: `${selectedFinger[0].toUpperCase() + selectedFinger.slice(1)} PIP`,
    liveMetricValue: activeAngle,
    avgFlexionSamples: [...prev.avgFlexionSamples.slice(-59), activeAngle],
  };
}
