import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarCheck2,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, ExercisePlan, FingerExerciseType } from '../types/rehab';
import {
  createInitialTrackerState,
  DEFAULT_EXERCISE_THRESHOLDS,
  evaluateHandExerciseFrame,
  HAND_SKELETON_CONNECTIONS,
  type ExerciseThresholds,
  type ExerciseTrackerState,
  type FeedbackColorState,
  type NormalizedLandmark,
} from '../utils/handGeometry';
import {
  buildPrescribedExerciseQueue,
  computeExerciseProgressStats,
  findNextPendingExerciseIndex,
  formatDurationCompact,
  resolveInitialQueueIndex,
  shouldTriggerExerciseCompletion,
  type CompletedExerciseRecord,
  type PrescribedExerciseQueueItem,
  type QueueItemStatus,
} from '../utils/exerciseQueue';
import { getUnifiedStatusBadgeStyle } from '../utils/scheduleReminders';
import { StepByStepExerciseGuideModal } from './StepByStepExerciseGuideModal';

interface LiveHandRehabMonitorProps {
  onNavigate: (page: AppPage) => void;
  initialExerciseType?: FingerExerciseType;
  initialPlanId?: string;
  autoStartOnMount?: boolean;
  onAutoStartConsumed?: () => void;
}

type CameraLifecycleState =
  | 'idle'
  | 'requesting_permission'
  | 'loading_model'
  | 'camera_ready'
  | 'tracking'
  | 'paused'
  | 'error';

type ModelStatus = 'unloaded' | 'loading' | 'loaded' | 'error';

const EXERCISE_LABELS: Record<FingerExerciseType, { title: string; guide: string; defaultTarget: number }> = {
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

const FEEDBACK_PALETTE: Record<
  FeedbackColorState,
  { stroke: string; fill: string; badgeBg: string; badgeText: string; label: string }
> = {
  green: {
    stroke: '#16A34A',
    fill: '#22C55E',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-800',
    label: 'Criteria Satisfied',
  },
  orange: {
    stroke: '#D97706',
    fill: '#F59E0B',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800',
    label: 'Adjustment Suggested',
  },
  red: {
    stroke: '#DC2626',
    fill: '#EF4444',
    badgeBg: 'bg-red-50 border-red-200',
    badgeText: 'text-red-800',
    label: 'Significant Deviation',
  },
  grey: {
    stroke: '#64748B',
    fill: '#94A3B8',
    badgeBg: 'bg-slate-100 border-slate-200',
    badgeText: 'text-slate-700',
    label: 'Awaiting Hand',
  },
};

const LOCAL_MODEL_URL = '/mediapipe/hand_landmarker.task';
const FALLBACK_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const LiveHandRehabMonitor: React.FC<LiveHandRehabMonitorProps> = ({
  onNavigate,
  initialExerciseType,
  initialPlanId,
  autoStartOnMount,
  onAutoStartConsumed,
}) => {
  const { workspace, apiFetch, refreshWorkspace } = useAuth();
  const activePlans = useMemo(
    () => workspace?.exercisePlans.filter((p) => p.status === 'active') || [],
    [workspace?.exercisePlans]
  );

  // Prescribed exercise queue for Automatic Next Exercise Navigation
  const [exerciseQueue, setExerciseQueue] = useState<PrescribedExerciseQueueItem[]>(() =>
    buildPrescribedExerciseQueue(activePlans, initialExerciseType)
  );
  const [currentQueueIndex, setCurrentQueueIndex] = useState<number>(() =>
    resolveInitialQueueIndex(
      buildPrescribedExerciseQueue(activePlans, initialExerciseType),
      initialPlanId,
      initialExerciseType
    )
  );
  const [queueStatuses, setQueueStatuses] = useState<Record<string, QueueItemStatus>>({});
  const [completedRecords, setCompletedRecords] = useState<CompletedExerciseRecord[]>([]);
  const [transitionCountdown, setTransitionCountdown] = useState<number | null>(null);
  const [justCompletedSummary, setJustCompletedSummary] = useState<{
    title: string;
    completedReps: number;
    targetReps: number;
    nextTitle: string | null;
  } | null>(null);
  const [allExercisesCompleted, setAllExercisesCompleted] = useState(false);
  const [completedAtTimestamp, setCompletedAtTimestamp] = useState<string | null>(null);

  const initialActiveItem = exerciseQueue[currentQueueIndex] || exerciseQueue[0];

  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    initialPlanId || initialActiveItem?.planId || ''
  );
  const [exerciseType, setExerciseType] = useState<FingerExerciseType>(
    initialActiveItem?.exerciseType || initialExerciseType || 'finger_open_close'
  );
  const [targetReps, setTargetReps] = useState<number>(
    initialActiveItem?.targetReps ||
      EXERCISE_LABELS[initialExerciseType || 'finger_open_close'].defaultTarget
  );
  const [selectedFinger, setSelectedFinger] = useState<'index' | 'middle' | 'ring' | 'little'>('index');
  const [thresholds, setThresholds] = useState<ExerciseThresholds>(DEFAULT_EXERCISE_THRESHOLDS);
  const [showThresholdPanel, setShowThresholdPanel] = useState(false);
  const [showVisualGuide, setShowVisualGuide] = useState(false);

  // Explicit camera & MediaPipe lifecycle state
  const [cameraState, setCameraState] = useState<CameraLifecycleState>('idle');
  const [modelStatus, setModelStatus] = useState<ModelStatus>('unloaded');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [tabPausedNotice, setTabPausedNotice] = useState(false);
  const [isMirrored, setIsMirrored] = useState(true);

  const [handDetected, setHandDetected] = useState(false);
  const [handsDetectedCount, setHandsDetectedCount] = useState(0);
  const [detectedHandSide, setDetectedHandSide] = useState<'Left' | 'Right' | 'Unknown'>('Unknown');
  const [landmarkCount, setLandmarkCount] = useState(0);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [painPausedNotice, setPainPausedNotice] = useState(false);
  const [savingSession, setSavingSession] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const [tracker, setTracker] = useState<ExerciseTrackerState>(() =>
    createInitialTrackerState(initialActiveItem?.exerciseType || initialExerciseType || 'finger_open_close')
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const startingLockRef = useRef<boolean>(false);
  const lastVideoTimeRef = useRef<number>(-1);
  const sessionStartIsoRef = useRef<string>(new Date().toISOString());
  const feedbackLogRef = useRef<string[]>([]);

  // Refs synced for the RAF detection loop and transition guards
  const cameraStateRef = useRef<CameraLifecycleState>(cameraState);
  cameraStateRef.current = cameraState;
  const isMirroredRef = useRef<boolean>(isMirrored);
  isMirroredRef.current = isMirrored;
  const exerciseTypeRef = useRef(exerciseType);
  exerciseTypeRef.current = exerciseType;
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const selectedFingerRef = useRef(selectedFinger);
  selectedFingerRef.current = selectedFinger;
  const targetRepsRef = useRef(targetReps);
  targetRepsRef.current = targetReps;
  const trackerRef = useRef(tracker);
  trackerRef.current = tracker;
  const elapsedSecondsRef = useRef(elapsedSeconds);
  elapsedSecondsRef.current = elapsedSeconds;
  const detectedHandSideRef = useRef(detectedHandSide);
  detectedHandSideRef.current = detectedHandSide;
  const painPausedRef = useRef(painPausedNotice);
  painPausedRef.current = painPausedNotice;

  const exerciseQueueRef = useRef(exerciseQueue);
  exerciseQueueRef.current = exerciseQueue;
  const currentQueueIndexRef = useRef(currentQueueIndex);
  currentQueueIndexRef.current = currentQueueIndex;
  const queueStatusesRef = useRef(queueStatuses);
  queueStatusesRef.current = queueStatuses;
  const allExercisesCompletedRef = useRef(allExercisesCompleted);
  allExercisesCompletedRef.current = allExercisesCompleted;
  const isTransitioningRef = useRef<boolean>(false);
  const pendingNextIndexRef = useRef<number | null>(null);
  const routineStartedRef = useRef<boolean>(false);
  const alreadySavedCurrentRef = useRef<boolean>(false);
  const onExerciseAutoCompletedRef = useRef<
    (completedReps: number, trackerSnapshot: ExerciseTrackerState) => void
  >(() => {});

  const isCameraConnected =
    cameraState === 'loading_model' ||
    cameraState === 'camera_ready' ||
    cameraState === 'tracking' ||
    cameraState === 'paused';

  const selectedPlan: ExercisePlan | undefined = activePlans.find((p) => p.id === selectedPlanId);
  const currentQueueItem: PrescribedExerciseQueueItem | undefined =
    exerciseQueue[currentQueueIndex] || exerciseQueue[0];

  // Sync queue when workspace plans finish loading before routine has begun
  useEffect(() => {
    if (routineStartedRef.current || isCameraConnected || allExercisesCompleted) return;
    const nextQueue = buildPrescribedExerciseQueue(activePlans, initialExerciseType);
    const nextIdx = resolveInitialQueueIndex(nextQueue, initialPlanId, initialExerciseType);
    const activeItem = nextQueue[nextIdx] || nextQueue[0];
    setExerciseQueue(nextQueue);
    setCurrentQueueIndex(nextIdx);
    if (activeItem) {
      setSelectedPlanId(activeItem.planId);
      setExerciseType(activeItem.exerciseType);
      setTargetReps(activeItem.targetReps);
      const fresh = createInitialTrackerState(activeItem.exerciseType);
      trackerRef.current = fresh;
      setTracker(fresh);
    }
  }, [activePlans, initialExerciseType, initialPlanId, isCameraConnected, allExercisesCompleted]);

  const resetTrackerState = useCallback((type: FingerExerciseType) => {
    const fresh = createInitialTrackerState(type);
    trackerRef.current = fresh;
    setTracker(fresh);
    setElapsedSeconds(0);
    elapsedSecondsRef.current = 0;
    setSessionCompleted(false);
    setPainPausedNotice(false);
    painPausedRef.current = false;
    setSavedMessage(null);
    setTransitionCountdown(null);
    setJustCompletedSummary(null);
    isTransitioningRef.current = false;
    pendingNextIndexRef.current = null;
    alreadySavedCurrentRef.current = false;
    feedbackLogRef.current = [];
    sessionStartIsoRef.current = new Date().toISOString();
  }, []);

  const handlePlanChange = (planId: string) => {
    setSelectedPlanId(planId);
    const qIdx = exerciseQueue.findIndex((item) => item.planId === planId || item.queueId === planId);
    if (qIdx >= 0) {
      setCurrentQueueIndex(qIdx);
      currentQueueIndexRef.current = qIdx;
    }
    const found = activePlans.find((p) => p.id === planId);
    if (found) {
      setExerciseType(found.exerciseType);
      setTargetReps(found.targetReps);
      resetTrackerState(found.exerciseType);
    }
  };

  // Sync canvas backing buffer to rendered stage dimensions * devicePixelRatio
  const syncCanvasDimensions = useCallback(() => {
    const stage = stageBoxRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }, []);

  useEffect(() => {
    const stage = stageBoxRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncCanvasDimensions();
    });
    observer.observe(stage);
    window.addEventListener('resize', syncCanvasDimensions);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncCanvasDimensions);
    };
  }, [syncCanvasDimensions]);

  const stopCamera = useCallback((nextState: CameraLifecycleState = 'idle') => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    startingLockRef.current = false;
    lastVideoTimeRef.current = -1;
    cameraStateRef.current = nextState;
    setCameraState(nextState);
    setHandDetected(false);
    setHandsDetectedCount(0);
    setDetectedHandSide('Unknown');
    setLandmarkCount(0);
    setTabPausedNotice(false);
  }, []);

  // Cleanup camera & MediaPipe resources on unmount
  useEffect(() => {
    return () => {
      stopCamera('idle');
      if (handLandmarkerRef.current) {
        handLandmarkerRef.current.close();
        handLandmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  // Pause tracking safely when browser tab becomes inactive
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && cameraStateRef.current === 'tracking') {
        cameraStateRef.current = 'paused';
        setCameraState('paused');
        setTabPausedNotice(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Session duration timer (pauses during countdown transitions, pause, or pain pause)
  useEffect(() => {
    if (
      cameraState !== 'tracking' ||
      sessionCompleted ||
      painPausedNotice ||
      transitionCountdown !== null ||
      allExercisesCompleted
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cameraState, sessionCompleted, painPausedNotice, transitionCountdown, allExercisesCompleted]);

  // Initialize MediaPipe Hand Landmarker only once and reuse
  const initHandLandmarker = useCallback(async (): Promise<HandLandmarker> => {
    if (handLandmarkerRef.current) {
      setModelStatus('loaded');
      return handLandmarkerRef.current;
    }

    setModelStatus('loading');

    // Verify local WASM loader asset first so failures surface clearly
    const wasmCheck = await fetch('/mediapipe-wasm/vision_wasm_internal.js', { method: 'HEAD' }).catch(
      () => null
    );
    if (!wasmCheck || !wasmCheck.ok) {
      setModelStatus('error');
      throw new Error('MediaPipe WASM runtime files failed to load from /mediapipe-wasm.');
    }

    // Prefer locally hosted model asset, fall back to official GCS URL if absent
    let modelUrl = LOCAL_MODEL_URL;
    const localModelCheck = await fetch(LOCAL_MODEL_URL, { method: 'HEAD' }).catch(() => null);
    if (!localModelCheck || !localModelCheck.ok) {
      modelUrl = FALLBACK_MODEL_URL;
    }

    const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');

    const tryCreate = async (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

    try {
      const landmarker = await tryCreate('GPU');
      handLandmarkerRef.current = landmarker;
      setModelStatus('loaded');
      return landmarker;
    } catch {
      try {
        const landmarker = await tryCreate('CPU');
        handLandmarkerRef.current = landmarker;
        setModelStatus('loaded');
        return landmarker;
      } catch (err) {
        setModelStatus('error');
        const msg = err instanceof Error ? err.message : 'Unable to initialize MediaPipe Hand Landmarker.';
        throw new Error(`MediaPipe model loading failed: ${msg}`);
      }
    }
  }, []);

  const drawSkeletonOnCanvas = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    allHands: NormalizedLandmark[][],
    feedbackState: FeedbackColorState,
    mirrored: boolean
  ) => {
    ctx.clearRect(0, 0, width, height);
    if (!allHands || allHands.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const palette = FEEDBACK_PALETTE[feedbackState];

    for (let h = 0; h < allHands.length; h++) {
      const landmarks = allHands[h];
      const isPrimary = h === 0;
      const lineStroke = isPrimary ? palette.stroke : '#0284C7';
      const pointFill = isPrimary ? palette.fill : '#38BDF8';

      ctx.lineWidth = (isPrimary ? 3.5 : 2.5) * dpr;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = lineStroke;

      // Connect all anatomical joints using official MediaPipe hand topology
      for (const [startIdx, endIdx] of HAND_SKELETON_CONNECTIONS) {
        const a = landmarks[startIdx];
        const b = landmarks[endIdx];
        if (!a || !b) continue;
        const ax = (mirrored ? 1 - a.x : a.x) * width;
        const ay = a.y * height;
        const bx = (mirrored ? 1 - b.x : b.x) * width;
        const by = b.y * height;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Draw all 21 landmarks (wrist + thumb, index, middle, ring, little joints & tips)
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        const x = (mirrored ? 1 - lm.x : lm.x) * width;
        const y = lm.y * height;
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        const isWrist = i === 0;
        const radius = (isTip ? 6.5 : isWrist ? 7.5 : 4.5) * dpr;

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = pointFill;
        ctx.fill();
        ctx.lineWidth = 2 * dpr;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      }
    }
  };

  const runDetectionFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = handLandmarkerRef.current;

    if (!streamRef.current || !video || !canvas || cameraStateRef.current === 'idle' || cameraStateRef.current === 'error') {
      rafRef.current = null;
      return;
    }

    syncCanvasDimensions();

    const isPaused = cameraStateRef.current === 'paused';
    if (
      !isPaused &&
      landmarker &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      video.currentTime !== lastVideoTimeRef.current
    ) {
      lastVideoTimeRef.current = video.currentTime;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        try {
          const nowMs = performance.now();
          const result = landmarker.detectForVideo(video, nowMs);
          const detectedCount = result.landmarks ? result.landmarks.length : 0;
          setHandsDetectedCount(detectedCount);

          if (detectedCount > 0) {
            const primaryHand = result.landmarks[0] as NormalizedLandmark[];
            const confidence = result.handednesses?.[0]?.[0]?.score ?? 1;
            const rawHandedness = result.handednesses?.[0]?.[0]?.categoryName;
            const displaySide =
              isMirroredRef.current
                ? rawHandedness === 'Left'
                  ? 'Right'
                  : rawHandedness === 'Right'
                  ? 'Left'
                  : 'Unknown'
                : rawHandedness === 'Left'
                ? 'Left'
                : rawHandedness === 'Right'
                ? 'Right'
                : 'Unknown';

            setHandDetected(true);
            setDetectedHandSide(displaySide);
            setLandmarkCount(primaryHand.length);

            if (isTransitioningRef.current || allExercisesCompletedRef.current) {
              // Do not count movements during 3-second transition or after routine completion
              drawSkeletonOnCanvas(
                ctx,
                canvas.width,
                canvas.height,
                result.landmarks as NormalizedLandmark[][],
                'green',
                isMirroredRef.current
              );
            } else if (confidence < 0.5) {
              // Do not count repetitions when tracking confidence is insufficient
              const lowConfState: ExerciseTrackerState = {
                ...trackerRef.current,
                feedbackState: 'grey',
                feedbackMessage: 'Tracking confidence low. Hold your hand steadily in better lighting.',
              };
              trackerRef.current = lowConfState;
              setTracker(lowConfState);
              drawSkeletonOnCanvas(
                ctx,
                canvas.width,
                canvas.height,
                result.landmarks as NormalizedLandmark[][],
                'grey',
                isMirroredRef.current
              );
            } else {
              const nextState = evaluateHandExerciseFrame(
                primaryHand,
                exerciseTypeRef.current,
                trackerRef.current,
                thresholdsRef.current,
                selectedFingerRef.current,
                nowMs
              );

              if (nextState.feedbackMessage !== trackerRef.current.feedbackMessage) {
                feedbackLogRef.current = [...feedbackLogRef.current.slice(-14), nextState.feedbackMessage];
              }

              const completedNow = shouldTriggerExerciseCompletion({
                repsCompleted: nextState.repsCompleted,
                targetReps: targetRepsRef.current,
                confidence,
                isTransitioning: isTransitioningRef.current,
                allExercisesCompleted: allExercisesCompletedRef.current,
                painPaused: painPausedRef.current,
              });

              if (completedNow) {
                isTransitioningRef.current = true;
                const clampedState: ExerciseTrackerState = {
                  ...nextState,
                  repsCompleted: targetRepsRef.current,
                  feedbackState: 'green',
                  feedbackMessage: 'Exercise Completed Successfully!',
                };
                trackerRef.current = clampedState;
                setTracker(clampedState);

                drawSkeletonOnCanvas(
                  ctx,
                  canvas.width,
                  canvas.height,
                  result.landmarks as NormalizedLandmark[][],
                  'green',
                  isMirroredRef.current
                );

                setSessionCompleted(true);
                onExerciseAutoCompletedRef.current(targetRepsRef.current, clampedState);
              } else {
                trackerRef.current = nextState;
                setTracker(nextState);

                drawSkeletonOnCanvas(
                  ctx,
                  canvas.width,
                  canvas.height,
                  result.landmarks as NormalizedLandmark[][],
                  nextState.feedbackState,
                  isMirroredRef.current
                );
              }
            }
          } else {
            setHandDetected(false);
            setDetectedHandSide('Unknown');
            setLandmarkCount(0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const noHandState: ExerciseTrackerState = {
              ...trackerRef.current,
              feedbackState: 'grey',
              feedbackMessage: 'Hand not detected. Please place your hand clearly in front of the camera.',
            };
            trackerRef.current = noHandState;
            setTracker(noHandState);
          }
        } catch (frameErr) {
          console.error('HandLandmarker frame error:', frameErr);
        }
      }
    }

    rafRef.current = requestAnimationFrame(runDetectionFrame);
  }, [syncCanvasDimensions]);

  const requestCameraStream = async (): Promise<{ stream: MediaStream; mirrored: boolean }> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      return { stream, mirrored: true };
    } catch (primaryErr) {
      const name = primaryErr instanceof DOMException ? primaryErr.name : '';
      // Do not fall back on explicit permission denial or hardware-in-use lock
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'NotReadableError') {
        throw primaryErr;
      }
      // Fallback to simpler constraint so another available camera can open
      const fallbackStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      const settings = fallbackStream.getVideoTracks()[0]?.getSettings();
      const mirrored = settings?.facingMode !== 'environment';
      return { stream: fallbackStream, mirrored };
    }
  };

  const startCamera = async () => {
    if (startingLockRef.current || streamRef.current) {
      return;
    }
    if (allExercisesCompletedRef.current) {
      handleRestartRoutine();
    }
    startingLockRef.current = true;
    setCameraError(null);
    setPainPausedNotice(false);
    painPausedRef.current = false;
    setTabPausedNotice(false);
    setSavedMessage(null);

    // 1. Check secure context & browser support
    if (!window.isSecureContext) {
      startingLockRef.current = false;
      setCameraState('error');
      setCameraError(
        'Webcam access requires a secure browser context (HTTPS or localhost). Open REHABMATE over HTTPS or localhost.'
      );
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      startingLockRef.current = false;
      setCameraState('error');
      setCameraError('Webcam access (navigator.mediaDevices.getUserMedia) is not supported in this browser.');
      return;
    }

    try {
      // 2. Request camera permission immediately within user click gesture
      cameraStateRef.current = 'requesting_permission';
      setCameraState('requesting_permission');
      const { stream, mirrored } = await requestCameraStream();
      setIsMirrored(mirrored);
      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        throw new Error('No active video track returned by the camera.');
      }

      videoTrack.onended = () => {
        stopCamera('error');
        setCameraError('Camera disconnected. Reconnect your webcam and click Retry Camera.');
      };

      // 3 & 4. Attach MediaStream to visible <video> element
      const video = videoRef.current;
      if (!video) {
        throw new Error('Video display element is not mounted.');
      }

      video.srcObject = stream;

      // Wait for metadata so videoWidth/videoHeight are available
      if (video.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Video playback metadata failed to load.'));
          };
          const timer = window.setTimeout(() => {
            cleanup();
            resolve();
          }, 3000);
          const cleanup = () => {
            window.clearTimeout(timer);
            video.removeEventListener('loadedmetadata', onLoaded);
            video.removeEventListener('error', onErr);
          };
          video.addEventListener('loadedmetadata', onLoaded);
          video.addEventListener('error', onErr);
        });
      }

      // 5. Play live webcam video
      try {
        await video.play();
      } catch (playErr) {
        const msg = playErr instanceof Error ? playErr.message : 'Browser blocked video playback.';
        throw new Error(`Video playback failure: ${msg}`);
      }

      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setVideoDims({ w: video.videoWidth, h: video.videoHeight });
      }
      cameraStateRef.current = 'camera_ready';
      setCameraState('camera_ready');
      syncCanvasDimensions();

      // 6. Initialize (or reuse) MediaPipe Hand Landmarker
      cameraStateRef.current = 'loading_model';
      setCameraState('loading_model');
      await initHandLandmarker();

      // 7 & 8. Start single real-time detection loop
      routineStartedRef.current = true;
      sessionStartIsoRef.current = new Date().toISOString();
      lastVideoTimeRef.current = -1;
      cameraStateRef.current = 'tracking';
      setCameraState('tracking');
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(runDetectionFrame);
    } catch (err) {
      stopCamera('error');
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. Allow webcam access in your browser site settings and click Retry Camera.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError('No camera found. Connect a webcam and click Retry Camera.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError(
          'Camera is already being used by another application or browser tab. Close the other app and click Retry Camera.'
        );
      } else {
        setCameraError(err instanceof Error ? err.message : 'Unable to start live camera feed.');
      }
    } finally {
      startingLockRef.current = false;
    }
  };

  const handlePauseResume = () => {
    if (cameraState === 'tracking') {
      cameraStateRef.current = 'paused';
      setCameraState('paused');
      setTabPausedNotice(false);
    } else if (cameraState === 'paused') {
      setTabPausedNotice(false);
      cameraStateRef.current = 'tracking';
      setCameraState('tracking');
    }
  };

  const startCameraRef = useRef(startCamera);
  startCameraRef.current = startCamera;
  useEffect(() => {
    if (!autoStartOnMount) return;
    onAutoStartConsumed?.();
    if (!streamRef.current && !startingLockRef.current) {
      void startCameraRef.current();
    }
  }, [autoStartOnMount, onAutoStartConsumed]);

  const handleOpenVisualGuide = () => {
    if (cameraStateRef.current === 'tracking') {
      cameraStateRef.current = 'paused';
      setCameraState('paused');
    }
    setShowVisualGuide(true);
  };

  const handleStartFromVisualGuide = () => {
    setShowVisualGuide(false);
    if (!isCameraConnected) {
      void startCamera();
    } else if (cameraStateRef.current === 'paused') {
      setTabPausedNotice(false);
      cameraStateRef.current = 'tracking';
      setCameraState('tracking');
    }
  };

  const saveSessionToServer = useCallback(
    async (
      status: 'completed' | 'paused_pain' | 'incomplete' | 'skipped',
      override?: {
        planId?: string;
        exerciseType: FingerExerciseType;
        exerciseName: string;
        targetReps: number;
        completedReps: number;
        durationSeconds: number;
        trackerSnapshot: ExerciseTrackerState;
      }
    ) => {
      setSavingSession(true);
      setSavedMessage(null);
      const snap = override?.trackerSnapshot || trackerRef.current;
      const usedExerciseType = override?.exerciseType || exerciseTypeRef.current;
      const usedExerciseName = override?.exerciseName || EXERCISE_LABELS[usedExerciseType].title;
      const usedTargetReps = override?.targetReps || targetRepsRef.current;
      const usedCompletedReps = override?.completedReps ?? snap.repsCompleted;
      const usedDurationSeconds = override?.durationSeconds ?? elapsedSecondsRef.current;
      const usedPlanId = override?.planId ?? (selectedPlan?.id || '');

      try {
        const avgSpread =
          snap.avgSpreadSamples.length > 0
            ? Number(
                (snap.avgSpreadSamples.reduce((a, b) => a + b, 0) / snap.avgSpreadSamples.length).toFixed(2)
              )
            : undefined;
        const avgFlex =
          snap.avgFlexionSamples.length > 0
            ? Math.round(
                snap.avgFlexionSamples.reduce((a, b) => a + b, 0) / snap.avgFlexionSamples.length
              )
            : undefined;

        await apiFetch('/api/exercise-sessions', {
          method: 'POST',
          body: JSON.stringify({
            planId: usedPlanId,
            exerciseType: usedExerciseType,
            exerciseName: usedExerciseName,
            startedAt: sessionStartIsoRef.current,
            endedAt: new Date().toISOString(),
            durationSeconds: usedDurationSeconds,
            targetReps: usedTargetReps,
            completedReps: usedCompletedReps,
            validCycles: usedCompletedReps,
            accuracySummary: `${usedCompletedReps}/${usedTargetReps} cycles tracked via 21-landmark MediaPipe`,
            status,
            feedbackLog: feedbackLogRef.current,
            handSide:
              detectedHandSideRef.current === 'Left'
                ? 'Left'
                : detectedHandSideRef.current === 'Right'
                ? 'Right'
                : 'Right',
            avgSpreadRatio: avgSpread,
            avgFlexionAngle: avgFlex,
          }),
        });
        await refreshWorkspace();
        setSavedMessage(
          status === 'paused_pain'
            ? 'Session paused for safety and logged. Please contact your clinician before resuming.'
            : `"${usedExerciseName}" saved to your Recovery History and Digital Recovery Passport.`
        );
      } catch (err) {
        setCameraError(err instanceof Error ? err.message : 'Unable to save session.');
      } finally {
        setSavingSession(false);
      }
    },
    [apiFetch, refreshWorkspace, selectedPlan?.id]
  );

  const loadQueueExerciseAt = useCallback((nextIndex: number) => {
    const queue = exerciseQueueRef.current;
    const nextItem = queue[nextIndex];
    if (!nextItem) return;

    currentQueueIndexRef.current = nextIndex;
    setCurrentQueueIndex(nextIndex);
    setSelectedPlanId(nextItem.planId);
    setExerciseType(nextItem.exerciseType);
    exerciseTypeRef.current = nextItem.exerciseType;
    setTargetReps(nextItem.targetReps);
    targetRepsRef.current = nextItem.targetReps;

    const fresh = createInitialTrackerState(nextItem.exerciseType);
    trackerRef.current = fresh;
    setTracker(fresh);
    setElapsedSeconds(0);
    elapsedSecondsRef.current = 0;
    setSessionCompleted(false);
    setTransitionCountdown(null);
    setJustCompletedSummary(null);
    isTransitioningRef.current = false;
    pendingNextIndexRef.current = null;
    alreadySavedCurrentRef.current = false;
    feedbackLogRef.current = [];
    sessionStartIsoRef.current = new Date().toISOString();
  }, []);

  const finalizeRoutineCompletion = useCallback(() => {
    allExercisesCompletedRef.current = true;
    setAllExercisesCompleted(true);
    setCompletedAtTimestamp(new Date().toISOString());
    setTransitionCountdown(null);
    setJustCompletedSummary(null);
    isTransitioningRef.current = false;
    pendingNextIndexRef.current = null;
    stopCamera('idle');
  }, [stopCamera]);

  const handleExerciseAutoCompleted = useCallback(
    (completedReps: number, trackerSnapshot: ExerciseTrackerState) => {
      const queue = exerciseQueueRef.current;
      const idx = currentQueueIndexRef.current;
      const item = queue[idx];
      if (!item) return;

      // Prevent duplicate completion handling for the same queue item
      if (queueStatusesRef.current[item.queueId] === 'completed') {
        return;
      }

      routineStartedRef.current = true;
      alreadySavedCurrentRef.current = true;

      const updatedStatuses: Record<string, QueueItemStatus> = {
        ...queueStatusesRef.current,
        [item.queueId]: 'completed',
      };
      queueStatusesRef.current = updatedStatuses;
      setQueueStatuses(updatedStatuses);

      const durationSec = elapsedSecondsRef.current;
      const record: CompletedExerciseRecord = {
        queueId: item.queueId,
        planId: item.planId,
        title: item.title,
        exerciseType: item.exerciseType,
        targetReps: item.targetReps,
        completedReps,
        durationSeconds: durationSec,
        status: 'completed',
        completedAt: new Date().toISOString(),
      };
      setCompletedRecords((prev) => [
        ...prev.filter((r) => r.queueId !== item.queueId),
        record,
      ]);

      void saveSessionToServer('completed', {
        planId: item.planId,
        exerciseType: item.exerciseType,
        exerciseName: item.title,
        targetReps: item.targetReps,
        completedReps,
        durationSeconds: durationSec,
        trackerSnapshot,
      });

      const nextIndex = findNextPendingExerciseIndex(queue, updatedStatuses, idx);
      pendingNextIndexRef.current = nextIndex;

      setJustCompletedSummary({
        title: item.title,
        completedReps,
        targetReps: item.targetReps,
        nextTitle: nextIndex >= 0 ? queue[nextIndex].title : null,
      });

      // Start 3-second countdown before moving to next exercise (or final screen)
      setTransitionCountdown(3);
    },
    [saveSessionToServer]
  );

  onExerciseAutoCompletedRef.current = handleExerciseAutoCompleted;

  // Countdown tick effect: freezes automatically if paused or pain reported
  useEffect(() => {
    if (
      transitionCountdown === null ||
      cameraState !== 'tracking' ||
      painPausedNotice ||
      allExercisesCompleted
    ) {
      return;
    }

    if (transitionCountdown <= 0) {
      const nextIdx = pendingNextIndexRef.current;
      if (nextIdx !== null && nextIdx >= 0) {
        loadQueueExerciseAt(nextIdx);
      } else {
        finalizeRoutineCompletion();
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setTransitionCountdown((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    transitionCountdown,
    cameraState,
    painPausedNotice,
    allExercisesCompleted,
    loadQueueExerciseAt,
    finalizeRoutineCompletion,
  ]);

  const handleSkipCurrentExercise = () => {
    if (!currentQueueItem || isTransitioningRef.current || allExercisesCompleted) return;
    routineStartedRef.current = true;
    const updatedStatuses: Record<string, QueueItemStatus> = {
      ...queueStatusesRef.current,
      [currentQueueItem.queueId]: 'skipped',
    };
    queueStatusesRef.current = updatedStatuses;
    setQueueStatuses(updatedStatuses);

    setCompletedRecords((prev) => [
      ...prev.filter((r) => r.queueId !== currentQueueItem.queueId),
      {
        queueId: currentQueueItem.queueId,
        planId: currentQueueItem.planId,
        title: currentQueueItem.title,
        exerciseType: currentQueueItem.exerciseType,
        targetReps: currentQueueItem.targetReps,
        completedReps: 0,
        durationSeconds: elapsedSecondsRef.current,
        status: 'skipped',
        completedAt: new Date().toISOString(),
      },
    ]);

    void saveSessionToServer('skipped', {
      planId: currentQueueItem.planId,
      exerciseType: currentQueueItem.exerciseType,
      exerciseName: currentQueueItem.title,
      targetReps: currentQueueItem.targetReps,
      completedReps: 0,
      durationSeconds: elapsedSecondsRef.current,
      trackerSnapshot: trackerRef.current,
    });

    const nextIndex = findNextPendingExerciseIndex(
      exerciseQueueRef.current,
      updatedStatuses,
      currentQueueIndexRef.current
    );
    if (nextIndex >= 0) {
      loadQueueExerciseAt(nextIndex);
    } else {
      finalizeRoutineCompletion();
    }
  };

  const handleRestartRoutine = () => {
    const freshQueue = buildPrescribedExerciseQueue(activePlans, initialExerciseType);
    const startIdx = 0;
    const firstItem = freshQueue[startIdx];
    setExerciseQueue(freshQueue);
    exerciseQueueRef.current = freshQueue;
    setQueueStatuses({});
    queueStatusesRef.current = {};
    setCompletedRecords([]);
    setAllExercisesCompleted(false);
    allExercisesCompletedRef.current = false;
    setCompletedAtTimestamp(null);
    routineStartedRef.current = false;
    if (firstItem) {
      loadQueueExerciseAt(startIdx);
    }
    setSavedMessage(null);
  };

  const handleReportPainPause = async () => {
    setPainPausedNotice(true);
    painPausedRef.current = true;
    setTransitionCountdown(null);
    setJustCompletedSummary(null);
    isTransitioningRef.current = false;
    pendingNextIndexRef.current = null;
    stopCamera('idle');
    if (!alreadySavedCurrentRef.current) {
      await saveSessionToServer('paused_pain');
    }
  };

  const handleStopAndSave = async () => {
    const reps = tracker.repsCompleted;
    const secs = elapsedSeconds;
    const alreadySaved = alreadySavedCurrentRef.current;
    setTransitionCountdown(null);
    setJustCompletedSummary(null);
    isTransitioningRef.current = false;
    pendingNextIndexRef.current = null;
    stopCamera('idle');
    if (!alreadySaved && (reps > 0 || secs > 5)) {
      await saveSessionToServer(reps >= targetReps ? 'completed' : 'incomplete');
    }
  };

  const progressStats = computeExerciseProgressStats(
    exerciseQueue,
    queueStatuses,
    completedRecords,
    currentQueueIndex,
    allExercisesCompleted
  );

  const palette = FEEDBACK_PALETTE[tracker.feedbackState];
  const progressPct = Math.min(100, Math.round((tracker.repsCompleted / Math.max(1, targetReps)) * 100));

  const trackingStatusLabel =
    cameraState === 'tracking'
      ? 'Active'
      : cameraState === 'paused'
      ? 'Paused'
      : cameraState === 'loading_model'
      ? 'Initializing'
      : 'Stopped';

  const modelStatusLabel =
    modelStatus === 'loaded'
      ? 'Loaded'
      : modelStatus === 'loading'
      ? 'Loading'
      : modelStatus === 'error'
      ? 'Error'
      : 'Not Loaded';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Live Camera Finger Rehabilitation Monitoring
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time 21-landmark MediaPipe Hand Landmarker tracking with automatic movement cycle counting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenVisualGuide}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            How to Perform This Exercise
          </button>
          <button
            type="button"
            onClick={() => setShowThresholdPanel((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Configure Thresholds
          </button>
          <button
            type="button"
            onClick={handleReportPainPause}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="w-4 h-4" />
            Pain / Discomfort — Pause
          </button>
        </div>
      </div>

      {/* Pain Safety Pause Banner */}
      {painPausedNotice && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-red-900">Exercise Paused for Your Safety</h2>
              <p className="text-sm text-red-800 mt-0.5">
                Never exercise through pain. Rest your hand and contact{' '}
                {workspace?.patientProfile?.assignedDoctorName || 'your assigned physiotherapist'} or log your symptoms
                in Pain Tracking.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pain-tracking')}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
          >
            Log Pain Report
          </button>
        </div>
      )}

      {/* Exercise Progress Indicator */}
      {exerciseQueue.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-bold text-slate-900 text-sm font-mono-tabular">
                Exercise {progressStats.currentExerciseNumber} of {progressStats.totalExercises}
              </span>
              <span className="text-emerald-700 font-semibold font-mono-tabular">
                Completed: {progressStats.completedCount}
              </span>
              <span className="text-slate-600 font-medium font-mono-tabular">
                Remaining: {progressStats.remainingCount}
              </span>
              <span className="text-teal-700 font-semibold font-mono-tabular">
                Overall Progress: {progressStats.overallProgressPct}%
              </span>
            </div>

            {!allExercisesCompleted && transitionCountdown === null && exerciseQueue.length > 1 && (
              <button
                type="button"
                onClick={handleSkipCurrentExercise}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Skip Exercise
              </button>
            )}
          </div>

          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-300"
              style={{ width: `${progressStats.overallProgressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {exerciseQueue.map((item, idx) => {
              const status = queueStatuses[item.queueId] || 'pending';
              const isCurrent = !allExercisesCompleted && idx === currentQueueIndex;
              const badgeStyle = getUnifiedStatusBadgeStyle(status);
              return (
                <div
                  key={item.queueId}
                  className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                    status === 'completed'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : isCurrent
                      ? 'bg-teal-50 border-teal-300 text-teal-950 font-semibold'
                      : status === 'missed'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : status === 'skipped'
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {item.title}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${badgeStyle.badgeClass}`}>
                    {badgeStyle.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Final Completion Screen when all prescribed exercises are finished */}
      {allExercisesCompleted && (
        <div className="bg-white border-2 border-emerald-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Daily Rehabilitation Routine Complete
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                Congratulations! You have completed all your prescribed exercises for today.
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Exercises Completed</div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
                {progressStats.completedCount} / {progressStats.totalExercises}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Total Valid Repetitions</div>
              <div className="text-2xl font-bold font-mono-tabular text-teal-700 mt-1">
                {progressStats.totalValidReps}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Total Duration
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
                {formatDurationCompact(progressStats.totalDurationSeconds)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Overall Completion</div>
              <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
                {progressStats.overallProgressPct}%
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <CalendarCheck2 className="w-3.5 h-3.5" />
                Completed At
              </div>
              <div className="text-xs font-semibold font-mono-tabular text-slate-900 mt-1.5 leading-snug">
                {completedAtTimestamp ? new Date(completedAtTimestamp).toLocaleString() : new Date().toLocaleString()}
              </div>
            </div>
          </div>

          {completedRecords.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="text-xs font-semibold text-slate-700">Today&apos;s Session Summary</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {completedRecords.map((rec) => (
                  <div
                    key={rec.queueId}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-slate-800">{rec.title}</span>
                    <span className="font-mono-tabular font-semibold text-emerald-700">
                      {rec.status === 'skipped'
                        ? 'Skipped'
                        : `${rec.completedReps}/${rec.targetReps} reps · ${formatDurationCompact(rec.durationSeconds)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleRestartRoutine}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Start Another Routine
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recovery-analytics')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              View Analytics
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recovery-passport')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              View Recovery Passport
            </button>
          </div>
        </div>
      )}

      {/* Exercise Selection Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        {activePlans.length > 0 && (
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Doctor-Approved Plan</label>
            <select
              value={selectedPlanId}
              onChange={(e) => handlePlanChange(e.target.value)}
              disabled={isCameraConnected}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60"
            >
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.targetReps} reps)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={activePlans.length > 0 ? 'md:col-span-4' : 'md:col-span-6'}>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">Finger Exercise Mode</label>
          <select
            value={exerciseType}
            disabled={isCameraConnected}
            onChange={(e) => {
              const nextType = e.target.value as FingerExerciseType;
              const nextTarget = EXERCISE_LABELS[nextType].defaultTarget;
              setExerciseType(nextType);
              setTargetReps(nextTarget);
              setExerciseQueue((prev) =>
                prev.map((item, idx) =>
                  idx === currentQueueIndex
                    ? {
                        ...item,
                        title: EXERCISE_LABELS[nextType].title,
                        exerciseType: nextType,
                        targetReps: nextTarget,
                        instructions: EXERCISE_LABELS[nextType].guide,
                      }
                    : item
                )
              );
              resetTrackerState(nextType);
            }}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60"
          >
            <option value="finger_open_close">1. Finger Open and Close</option>
            <option value="finger_spread_close">2. Finger Spreading and Closing</option>
            <option value="thumb_fingertip_touch">3. Thumb-to-Fingertip Touch</option>
            <option value="individual_finger_bend">4. Individual Finger Bending & Straightening</option>
          </select>
        </div>

        {exerciseType === 'individual_finger_bend' ? (
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Target Finger</label>
            <select
              value={selectedFinger}
              onChange={(e) => setSelectedFinger(e.target.value as 'index' | 'middle' | 'ring' | 'little')}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="index">Index Finger</option>
              <option value="middle">Middle Finger</option>
              <option value="ring">Ring Finger</option>
              <option value="little">Little Finger</option>
            </select>
          </div>
        ) : (
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Target Repetitions</label>
            <input
              type="number"
              min={1}
              max={50}
              value={targetReps}
              disabled={isCameraConnected}
              onChange={(e) => {
                const nextReps = Math.max(1, Number(e.target.value) || 5);
                setTargetReps(nextReps);
                setExerciseQueue((prev) =>
                  prev.map((item, idx) =>
                    idx === currentQueueIndex ? { ...item, targetReps: nextReps } : item
                  )
                );
              }}
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60"
            />
          </div>
        )}

        <div className="md:col-span-2 flex justify-end">
          <button
            type="button"
            onClick={() => resetTrackerState(exerciseType)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Count
          </button>
        </div>
      </div>

      {/* Configurable Thresholds Drawer */}
      {showThresholdPanel && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Open Palm Ratio ({thresholds.openRatioMin})
            </label>
            <input
              type="range"
              min={1.25}
              max={1.85}
              step={0.03}
              value={thresholds.openRatioMin}
              onChange={(e) => setThresholds((t) => ({ ...t, openRatioMin: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Closed Fist Ratio ({thresholds.closeRatioMax})
            </label>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.03}
              value={thresholds.closeRatioMax}
              onChange={(e) => setThresholds((t) => ({ ...t, closeRatioMax: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Finger Spread Ratio ({thresholds.spreadRatioMin})
            </label>
            <input
              type="range"
              min={0.75}
              max={1.3}
              step={0.03}
              value={thresholds.spreadRatioMin}
              onChange={(e) => setThresholds((t) => ({ ...t, spreadRatioMin: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Bent Finger Angle ({thresholds.bentAngleMax} deg)
            </label>
            <input
              type="range"
              min={75}
              max={135}
              step={3}
              value={thresholds.bentAngleMax}
              onChange={(e) => setThresholds((t) => ({ ...t, bentAngleMax: Number(e.target.value) }))}
              className="w-full accent-teal-600"
            />
          </div>
        </div>
      )}

      {/* Live Hand Status Bar (Required Section 7 Readouts) */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div>
          <span className="text-slate-500">Camera:</span>{' '}
          <span className={`font-semibold ${isCameraConnected ? 'text-emerald-700' : 'text-slate-700'}`}>
            {isCameraConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
        <div>
          <span className="text-slate-500">Hand:</span>{' '}
          <span className={`font-semibold ${handDetected ? 'text-emerald-700' : 'text-slate-700'}`}>
            {handDetected ? `Detected (${detectedHandSide})` : 'Not Detected'}
          </span>
        </div>
        <div>
          <span className="text-slate-500">Tracking:</span>{' '}
          <span className="font-semibold text-slate-900">{trackingStatusLabel}</span>
        </div>
        <div>
          <span className="text-slate-500">Hands Detected:</span>{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">
            {handsDetectedCount} {landmarkCount > 0 ? `(${landmarkCount} pts)` : ''}
          </span>
        </div>
        <div>
          <span className="text-slate-500">Model:</span>{' '}
          <span
            className={`font-semibold ${
              modelStatus === 'loaded'
                ? 'text-emerald-700'
                : modelStatus === 'error'
                ? 'text-red-700'
                : 'text-slate-700'
            }`}
          >
            {modelStatusLabel}
          </span>
        </div>
      </div>

      {/* Main Live Camera Viewport + Telemetry Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Webcam + 21-Landmark Canvas */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <span className="font-semibold text-white">{EXERCISE_LABELS[exerciseType].title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {videoDims.w}x{videoDims.h}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!isCameraConnected ? (
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraState === 'requesting_permission'}
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraState === 'requesting_permission' ? 'Requesting Permission...' : 'Start Camera'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handlePauseResume}
                    disabled={cameraState === 'loading_model' || cameraState === 'camera_ready'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {cameraState === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {cameraState === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopAndSave}
                    disabled={savingSession}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5" />
                    {savingSession ? 'Saving...' : 'Stop Camera'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
            {/* Aspect-matched inner stage so video and canvas share exact pixel bounds on all screens */}
            <div
              ref={stageBoxRef}
              style={{ aspectRatio: `${videoDims.w} / ${videoDims.h}` }}
              className={`relative max-w-full max-h-full w-full h-full flex items-center justify-center ${
                isCameraConnected ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-fill ${isMirrored ? '-scale-x-100' : ''}`}
              />
              <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
            </div>

            {!isCameraConnected && (
              <div className="absolute inset-0 p-8 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-4 text-teal-400">
                  <CameraOff className="w-6 h-6" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  {cameraState === 'requesting_permission'
                    ? 'Waiting for Browser Camera Permission...'
                    : cameraState === 'error'
                    ? 'Camera Connection Issue'
                    : 'Ready for Live 21-Point Hand Tracking'}
                </h2>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed max-w-md">
                  {cameraState === 'requesting_permission'
                    ? 'Allow camera access in your browser permission prompt to start the live video feed.'
                    : 'Click Start Camera to open your webcam and display the real-time 21-landmark hand skeleton.'}
                </p>
                {cameraState === 'error' && (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Camera
                  </button>
                )}
              </div>
            )}

            {cameraState === 'loading_model' && (
              <div className="absolute top-3 left-3 px-3.5 py-2 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-white">
                Camera connected · Loading MediaPipe Hand Landmarker...
              </div>
            )}

            {cameraState === 'paused' && (
              <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center p-4">
                <div className="px-5 py-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm font-medium text-center space-y-2">
                  <div>
                    {tabPausedNotice
                      ? 'Tracking paused because this browser tab became inactive.'
                      : 'Tracking Paused — Click Resume when comfortable'}
                  </div>
                  <button
                    type="button"
                    onClick={handlePauseResume}
                    className="px-4 py-1.5 text-xs font-semibold text-slate-900 bg-white rounded-lg hover:bg-slate-100"
                  >
                    Resume Tracking
                  </button>
                </div>
              </div>
            )}

            {/* Exercise Completion & 3-Second Auto-Navigation Overlay */}
            {transitionCountdown !== null && justCompletedSummary && cameraState === 'tracking' && (
              <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-white border border-emerald-200 rounded-2xl p-6 text-center space-y-3 shadow-xl animate-[fadeIn_0.25s_ease-out]">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center animate-bounce">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Exercise Completed Successfully!
                  </div>
                  <div className="text-lg font-bold text-slate-900">{justCompletedSummary.title}</div>
                  <div className="text-sm font-mono-tabular font-semibold text-emerald-700">
                    Completed: {justCompletedSummary.completedReps}/{justCompletedSummary.targetReps}
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-sm font-semibold text-teal-800">
                      {justCompletedSummary.nextTitle
                        ? 'Great Job! Moving to Next Exercise'
                        : 'Great Job! Completing Today’s Routine'}
                    </div>
                    {justCompletedSummary.nextTitle && (
                      <div className="text-xs text-slate-600">
                        Up next: <span className="font-semibold text-slate-900">{justCompletedSummary.nextTitle}</span>
                      </div>
                    )}
                    <div className="text-2xl font-bold font-mono-tabular text-teal-600 pt-1">
                      {transitionCountdown}s
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Movement Feedback Bar */}
          <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold ${palette.badgeBg} ${palette.badgeText}`}
            >
              <span>{palette.label}</span>
            </div>
            <p className="text-sm font-medium text-slate-900 flex-1">{tracker.feedbackMessage}</p>
            <div className="text-xs font-mono-tabular text-slate-500 whitespace-nowrap">
              {tracker.liveMetricLabel}: {tracker.liveMetricValue}
            </div>
          </div>
        </div>

        {/* Right: Real-Time Repetition Counter & Guidance */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Session Progress</span>
              <span className="text-xs font-mono-tabular text-slate-600">
                {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, '0')}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-bold font-mono-tabular text-slate-900">{tracker.repsCompleted}</span>
              <span className="text-lg font-mono-tabular text-slate-400">/ {targetReps} reps</span>
            </div>

            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-teal-600 transition-all duration-150" style={{ width: `${progressPct}%` }} />
            </div>

            {sessionCompleted && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-emerald-900">Exercise Completed Successfully!</div>
                  <p className="text-xs font-mono-tabular font-medium text-emerald-800 mt-0.5">
                    {tracker.repsCompleted}/{targetReps} completed
                    {transitionCountdown !== null && justCompletedSummary?.nextTitle
                      ? ` · Next exercise in ${transitionCountdown}s`
                      : ''}
                  </p>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-700">How to Perform</div>
                <button
                  type="button"
                  onClick={handleOpenVisualGuide}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Step-by-Step Visual Guide
                </button>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {currentQueueItem?.instructions || EXERCISE_LABELS[exerciseType].guide}
              </p>
              {(selectedPlan?.precautions || currentQueueItem?.precautions) && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 mt-2">
                  Clinician precaution: {selectedPlan?.precautions || currentQueueItem?.precautions}
                </p>
              )}
            </div>

            {isCameraConnected && (
              <button
                type="button"
                onClick={handleStopAndSave}
                disabled={savingSession}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
              >
                {savingSession ? 'Saving Session...' : 'Finish & Save Session'}
              </button>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">21-Landmark Color Legend</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-emerald-700 font-medium">Green · Criteria satisfied</div>
              <div className="text-amber-700 font-medium">Orange · Needs correction</div>
              <div className="text-red-700 font-medium">Red · Outside range / frame</div>
              <div className="text-slate-600 font-medium">Grey · Hand not detected</div>
            </div>
            <p className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
              Disclaimer: Real-time computer vision assists home exercise repetition counting and posture awareness
              only. It is not a clinical accuracy tool or medical-grade diagnostic assessment.
            </p>
          </div>
        </div>
      </div>

      {cameraError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Camera
          </button>
        </div>
      )}

      {savedMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-4">
          <span>{savedMessage}</span>
          <button
            type="button"
            onClick={() => onNavigate('recovery-analytics')}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            View Analytics
          </button>
        </div>
      )}

      <StepByStepExerciseGuideModal
        isOpen={showVisualGuide}
        exerciseType={exerciseType}
        plan={selectedPlan || null}
        preferredLanguage={workspace?.patientProfile?.preferredLanguage || 'en'}
        onClose={() => setShowVisualGuide(false)}
        onStartExercise={handleStartFromVisualGuide}
      />
    </div>
  );
};
