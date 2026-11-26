import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Languages,
  RotateCcw,
  ShieldCheck,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ExercisePlan, FingerExerciseType } from '../types/rehab';
import {
  DEFAULT_EXERCISE_DEMO_VIDEOS,
  EXERCISE_VISUAL_GUIDES,
} from '../utils/exerciseVisualGuides';
import { ExerciseVideoPlayer } from './ExerciseVideoPlayer';

interface StepByStepExerciseGuideModalProps {
  isOpen: boolean;
  exerciseType: FingerExerciseType;
  plan?: ExercisePlan | null;
  preferredLanguage?: 'en' | 'ta';
  onClose: () => void;
  onStartExercise: () => void;
}

export const StepByStepExerciseGuideModal: React.FC<StepByStepExerciseGuideModalProps> = ({
  isOpen,
  exerciseType,
  plan,
  preferredLanguage = 'en',
  onClose,
  onStartExercise,
}) => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const guide = EXERCISE_VISUAL_GUIDES[exerciseType];
  const [stepIndex, setStepIndex] = useState(0);
  const [showTamil, setShowTamil] = useState<boolean>(preferredLanguage === 'ta');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoActionMsg, setVideoActionMsg] = useState<string | null>(null);
  const [videoActionError, setVideoActionError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setVideoActionMsg(null);
      setVideoActionError(null);
    }
  }, [isOpen, exerciseType, plan?.id]);

  if (!isOpen || !guide) {
    return null;
  }

  const totalSteps = guide.steps.length;
  const safeIndex = Math.min(Math.max(0, stepIndex), totalSteps - 1);
  const currentStep = guide.steps[safeIndex];
  const progressPct = Math.round(((safeIndex + 1) / totalSteps) * 100);
  const displayTitle = plan?.title || guide.exerciseName;

  const videoInfo =
    workspace?.exerciseDemoVideos?.[exerciseType] ?? DEFAULT_EXERCISE_DEMO_VIDEOS[exerciseType];

  const handleDoctorVideoUpload = async (file: File | null) => {
    if (!file) return;
    setVideoActionError(null);
    setVideoActionMsg(null);

    const ext = file.name.toLowerCase();
    const validMime = file.type === 'video/mp4' || file.type === 'video/webm';
    const validExt = ext.endsWith('.mp4') || ext.endsWith('.webm');
    if (!validMime || !validExt) {
      setVideoActionError('Please upload a valid MP4 (.mp4) or WebM (.webm) video file.');
      return;
    }

    setUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('video', file);
      await apiFetch(`/api/doctor/exercise-videos/${exerciseType}`, {
        method: 'POST',
        body: formData,
      });
      await refreshWorkspace();
      setVideoActionMsg(`Updated demonstration video (${file.name}).`);
    } catch (err) {
      setVideoActionError(
        err instanceof Error ? err.message : 'Unable to upload demonstration video.'
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-guide-title"
    >
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* 1. Header with Exercise Name */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
              <BookOpen className="w-3.5 h-3.5" />
              Step-by-Step Exercise Guide
            </div>
            <h2 id="visual-guide-title" className="text-xl font-bold text-slate-900">
              {displayTitle}
            </h2>
            <p className="text-xs text-slate-600">{guide.exercisePurpose}</p>
            {plan && (
              <div className="text-xs text-emerald-800 font-medium pt-0.5">
                Approved Plan: {plan.targetReps} repetitions · {plan.frequency} · Verified by{' '}
                {plan.verifiedByDoctorName}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowTamil((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                showTamil
                  ? 'bg-teal-50 text-teal-900 border-teal-300'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              {showTamil ? 'Tamil: Shown' : 'Show Tamil Explanation'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Visual Exercise Guide"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* 2 & 3. Exercise Demonstration Video Player (Watch & Replay) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-800">
                <Video className="w-4 h-4 text-teal-600" />
                Exercise Demonstration Video
              </div>
              {videoInfo.available && (
                <span className="text-[11px] text-slate-500">
                  {videoInfo.isCustomUpload
                    ? `Uploaded by ${videoInfo.uploadedByName || 'Clinician'} (${videoInfo.fileName})`
                    : 'Standard Clinical Demonstration Video'}
                </span>
              )}
            </div>

            <ExerciseVideoPlayer
              title={displayTitle}
              videoUrl={videoInfo.url}
              available={videoInfo.available}
              mimeType={videoInfo.mimeType}
              summaryText={guide.videoDemonstratesSummary}
              repetitionRule={guide.repetitionRule}
            />

            {/* Optional Authorized Doctor Inline Video Replace Control */}
            {user?.role === 'doctor' && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Clinician Video Management:</span>{' '}
                  Upload or replace this exercise demonstration video (MP4 or WebM).
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingVideo ? 'Uploading...' : 'Upload / Replace Video'}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    disabled={uploadingVideo}
                    className="hidden"
                    onChange={(e) => {
                      const chosen = e.target.files?.[0] || null;
                      e.target.value = '';
                      handleDoctorVideoUpload(chosen);
                    }}
                  />
                </label>
              </div>
            )}

            {videoActionMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                {videoActionMsg}
              </div>
            )}
            {videoActionError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {videoActionError}
              </div>
            )}
          </div>

          {/* 4. Written Instructions Below the Video */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-8 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-950">
              <span className="font-bold">Required Starting Position:</span>{' '}
              {guide.requiredStartingPosition}
            </div>
            <div className="md:col-span-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="font-mono-tabular">
                  Step {currentStep.stepNumber} of {totalSteps}
                </span>
                <span className="font-mono-tabular text-teal-700">{progressPct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Step Quick Dots */}
          <div className="flex flex-wrap items-center gap-2">
            {guide.steps.map((s, idx) => (
              <button
                key={s.stepNumber}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  idx === safeIndex
                    ? 'bg-teal-600 text-white border-teal-600'
                    : idx < safeIndex
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Step {s.stepNumber}
              </button>
            ))}
          </div>

          {/* Written Step Instructions Card */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Step {currentStep.stepNumber} of {totalSteps}
              </div>
              <h3 className="text-xl font-bold text-slate-900">{currentStep.stepTitle}</h3>
              <p className="text-base font-medium text-slate-800 leading-relaxed">
                {currentStep.simpleInstructionEn}
              </p>
            </div>

            {showTamil && (
              <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 space-y-1">
                <div className="text-xs font-bold text-teal-900">
                  Tamil Explanation (தமிழ் விளக்கம்)
                </div>
                <p className="text-sm text-teal-950 leading-relaxed">
                  {currentStep.tamilExplanation}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                <div className="text-xs font-bold text-slate-800">Correct Hand Movement</div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {currentStep.correctHandMovement}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Important Precautions
                </div>
                <p className="text-xs font-medium text-amber-950 leading-relaxed">
                  {currentStep.stepPrecaution}
                </p>
                {plan?.precautions && (
                  <p className="text-xs text-amber-900 pt-1 border-t border-amber-200/70">
                    Doctor Note: {plan.precautions}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Safety & Educational Notice */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              Safety Reminders
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700">
              {guide.safetyPrecautions.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
            <p className="text-[11px] font-medium text-slate-600 pt-1 border-t border-slate-200">
              {guide.educationalDisclaimer}
            </p>
          </div>
        </div>

        {/* 5. Footer Navigation Buttons + Start Exercise */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-45 rounded-xl transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous Step
            </button>
            <button
              type="button"
              disabled={safeIndex >= totalSteps - 1}
              onClick={() => setStepIndex((i) => Math.min(totalSteps - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 rounded-xl transition-colors"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setStepIndex(0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart Guide
            </button>
          </div>

          <button
            type="button"
            onClick={onStartExercise}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            Start Exercise
          </button>
        </div>
      </div>
    </div>
  );
};
