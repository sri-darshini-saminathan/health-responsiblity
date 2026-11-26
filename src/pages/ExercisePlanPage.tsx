import React, { useState } from 'react';
import { Accessibility, BookOpen, Camera, CheckCircle2, Languages, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, ExercisePlan, FingerExerciseType } from '../types/rehab';
import { FUTURE_FULL_BODY_EXERCISES } from '../utils/fullBodyPoseArchitecture';
import { StepByStepExerciseGuideModal } from '../components/StepByStepExerciseGuideModal';
import {
  getEffectiveExerciseScheduledTime,
  getLocalDateKey,
  getStoredGracePeriodMinutes,
  getUnifiedStatusBadgeStyle,
  resolveExercisePlanDailyStatus,
} from '../utils/scheduleReminders';

interface ExercisePlanPageProps {
  onNavigate: (page: AppPage) => void;
  onStartCameraForPlan: (type: FingerExerciseType, planId: string, autoStart?: boolean) => void;
}

export const ExercisePlanPage: React.FC<ExercisePlanPageProps> = ({
  onNavigate,
  onStartCameraForPlan,
}) => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const plans = (workspace?.exercisePlans || []).filter((p) => p.status === 'active');
  const sessions = workspace?.exerciseSessions || [];
  const gapLogs = workspace?.gapLogs || [];
  const localDate = getLocalDateKey();
  const preferredLang = workspace?.patientProfile?.preferredLanguage || 'en';
  const [viewLang, setViewLang] = useState<'en' | 'ta'>(preferredLang);
  const [simplifyingId, setSimplifyingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guidePlan, setGuidePlan] = useState<ExercisePlan | null>(null);

  const handleSimplify = async (planId: string) => {
    setSimplifyingId(planId);
    setErrorMsg(null);
    try {
      await apiFetch('/api/ai/simplify-instruction', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      });
      await refreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to simplify instruction.');
    } finally {
      setSimplifyingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctor-Approved Exercise Plan</h1>
          <p className="text-sm text-slate-600 mt-1">
            Only exercises verified by your assigned clinician appear here. Switch between English and Tamil simple guidance.
          </p>
        </div>

        <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setViewLang('en')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              viewLang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setViewLang('ta')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              viewLang === 'ta' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            தமிழ் (Tamil)
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}

      {plans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-900">No verified exercise plans yet</div>
          <p className="text-xs text-slate-500">
            Upload a physiotherapy report so your doctor can approve your guided home plan.
          </p>
          {user?.role === 'patient' && (
            <button
              type="button"
              onClick={() => onNavigate('upload-document')}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg"
            >
              Upload Medical Record
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {plans.map((plan, index) => {
            const { status: exStatus } = resolveExercisePlanDailyStatus({
              plan,
              sessions,
              gapLogs,
              localDate,
              gracePeriodMinutes: getStoredGracePeriodMinutes(),
              fallbackScheduledTime: getEffectiveExerciseScheduledTime(plan, index),
            });
            const badgeStyle = getUnifiedStatusBadgeStyle(exStatus);
            return (
            <div key={plan.id} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">{plan.title}</h2>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${badgeStyle.badgeClass}`}
                      >
                        {badgeStyle.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {plan.targetReps} reps · {plan.frequency} · {plan.durationMinutes} min
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified
                  </span>
                </div>

                <div className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-xl p-3.5">
                  <div className="font-semibold text-slate-900 mb-1">Clinician Instruction</div>
                  <p>{plan.instructions}</p>
                  <div className="text-[11px] text-slate-500 mt-2">
                    Approved by {plan.verifiedByDoctorName} · {new Date(plan.approvedAt).toLocaleDateString()}
                  </div>
                </div>

                {/* AI Medical Instruction Simplifier (English & Tamil) */}
                <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                      <Languages className="w-3.5 h-3.5" />
                      Simple Explanation ({viewLang === 'ta' ? 'Tamil' : 'English'})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSimplify(plan.id)}
                      disabled={simplifyingId === plan.id}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      {simplifyingId === plan.id ? 'Simplifying...' : 'Refresh via Gemini'}
                    </button>
                  </div>
                  <p className="text-xs text-teal-950 leading-relaxed">
                    {viewLang === 'ta'
                      ? plan.simplifiedTa || 'Click Refresh via Gemini to translate verified instructions into simple Tamil.'
                      : plan.simplifiedEn || plan.instructions}
                  </p>
                  <p className="text-[10px] text-teal-700">
                    Informational explanation of verified instructions only; not a replacement for professional medical advice.
                  </p>
                </div>

                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  Precautions: {plan.precautions}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setGuidePlan(plan)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  How to Perform This Exercise
                </button>
                {user?.role === 'patient' && (
                  <button
                    type="button"
                    onClick={() => onStartCameraForPlan(plan.exerciseType, plan.id)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    Start Live Camera Tracking
                  </button>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}

      {guidePlan && (
        <StepByStepExerciseGuideModal
          isOpen={Boolean(guidePlan)}
          exerciseType={guidePlan.exerciseType}
          plan={guidePlan}
          preferredLanguage={preferredLang}
          onClose={() => setGuidePlan(null)}
          onStartExercise={() => {
            const target = guidePlan;
            setGuidePlan(null);
            onStartCameraForPlan(target.exerciseType, target.id, true);
          }}
        />
      )}

      {/* Section 12: Separate Full-Body Pose Landmarker Architecture Module */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Accessibility className="w-5 h-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">
              Full-Body Rehabilitation Architecture (MediaPipe Pose Landmarker — Separate Module)
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-600">
            Architecture Ready · Separate from 21-Point Hand Landmarker
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Full-body exercises require MediaPipe&apos;s 33-landmark Pose Landmarker rather than Hand Landmarker. These modules are architecturally isolated for future expansion:
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FUTURE_FULL_BODY_EXERCISES.map((item) => (
            <div key={item.type} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <div className="text-sm font-bold text-slate-900">{item.title}</div>
              <div className="text-[11px] font-mono text-teal-700">{item.targetJointLabel}</div>
              <p className="text-xs text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
