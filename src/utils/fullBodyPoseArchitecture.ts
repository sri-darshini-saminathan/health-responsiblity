// Architectural blueprint for future full-body rehabilitation modules (Section 12).
// Kept strictly separate from MediaPipe Hand Landmarker finger tracking.
// Do NOT use Hand Landmarker for full-body detection; future expansion will initialize
// @mediapipe/tasks-vision PoseLandmarker with 33 body landmarks.

export type FullBodyExerciseType =
  | 'straight_leg_raise'
  | 'knee_bending'
  | 'shoulder_movement'
  | 'arm_raising';

export interface FullBodyExerciseSpec {
  type: FullBodyExerciseType;
  title: string;
  requiredPoseLandmarks: number[];
  targetJointLabel: string;
  implementationStatus: 'architecture_ready_future_module';
  description: string;
}

export const FUTURE_FULL_BODY_EXERCISES: FullBodyExerciseSpec[] = [
  {
    type: 'straight_leg_raise',
    title: 'Straight Leg Raise',
    requiredPoseLandmarks: [23, 25, 27, 24, 26, 28],
    targetJointLabel: 'Hip-Knee-Ankle Angle (Pose Landmarker)',
    implementationStatus: 'architecture_ready_future_module',
    description: 'Planned extension using MediaPipe Pose Landmarker (33-point full body model) for lower-limb elevation tracking.',
  },
  {
    type: 'knee_bending',
    title: 'Knee Bending (Flexion & Extension)',
    requiredPoseLandmarks: [23, 25, 27],
    targetJointLabel: 'Knee Joint Flexion Arc',
    implementationStatus: 'architecture_ready_future_module',
    description: 'Planned extension measuring hip-knee-ankle sagittal angle via Pose Landmarker.',
  },
  {
    type: 'shoulder_movement',
    title: 'Shoulder Pendulum & Abduction',
    requiredPoseLandmarks: [11, 13, 15, 23],
    targetJointLabel: 'Shoulder-Elbow-Torso Angle',
    implementationStatus: 'architecture_ready_future_module',
    description: 'Planned extension for upper-limb abduction range monitoring via Pose Landmarker.',
  },
  {
    type: 'arm_raising',
    title: 'Controlled Arm Raising',
    requiredPoseLandmarks: [12, 14, 16, 24],
    targetJointLabel: 'Glenohumeral Elevation Angle',
    implementationStatus: 'architecture_ready_future_module',
    description: 'Planned extension tracking overhead reach symmetry via Pose Landmarker.',
  },
];
