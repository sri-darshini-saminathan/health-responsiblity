import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Check, Clock, SkipForward, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildChronologicalDailyTimeline,
  findDueSmartNotifications,
  getLocalDateKey,
  getStoredGracePeriodMinutes,
  type SmartReminderPopupItem,
} from '../utils/scheduleReminders';

export const SmartReminderBanner: React.FC = () => {
  const { user, workspace, apiFetch, refreshWorkspace } = useAuth();
  const [activePopups, setActivePopups] = useState<SmartReminderPopupItem[]>([]);
  const [skippingKey, setSkippingKey] = useState<string | null>(null);
  const [skipReason, setSkipReason] = useState('');
  const [showSnoozeOptions, setShowSnoozeOptions] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const deliveredKeysRef = useRef<Set<string>>(new Set());

  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const tick = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(tick);
  }, []);

  const timeline = useMemo(() => {
    if (!workspace || user?.role !== 'patient') return [];
    const now = new Date(nowTick);
    return buildChronologicalDailyTimeline({
      foodSchedules: workspace.foodSchedules || [],
      foodConfirmations: workspace.foodConfirmations || [],
      medicineSchedules: workspace.medicineSchedules || [],
      medicineConfirmations: workspace.medicineConfirmations || [],
      localDate: getLocalDateKey(now),
      now,
      gracePeriodMinutes: getStoredGracePeriodMinutes(),
    });
  }, [workspace, user?.role, nowTick]);

  useEffect(() => {
    if (user?.role !== 'patient' || timeline.length === 0) {
      setActivePopups([]);
      return;
    }

    const evaluateDue = () => {
      const now = new Date();
      const due = findDueSmartNotifications({
        timeline,
        now,
        deliveredKeys: deliveredKeysRef.current,
        localDate: getLocalDateKey(now),
      });

      if (due.length > 0) {
        for (const item of due) {
          deliveredKeysRef.current.add(item.dedupKey);
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(item.title, { body: `${item.message} (${item.detailLine})` });
            } catch {
              // Ignore browser Notification constructor errors in restricted contexts
            }
          }
        }
        setActivePopups((prev) => {
          const existingIds = new Set(prev.map((p) => `${p.kind}:${p.confirmationId}`));
          const additions = due.filter((d) => !existingIds.has(`${d.kind}:${d.confirmationId}`));
          return [...prev, ...additions];
        });
      }
    };

    evaluateDue();
    const timer = window.setInterval(evaluateDue, 15000);
    return () => window.clearInterval(timer);
  }, [timeline, user?.role]);

  // Remove popups that are completed, skipped, explicitly missed, or snoozed into the future
  useEffect(() => {
    const nowMs = Date.now();
    const actionableSet = new Set(
      timeline
        .filter((t) => {
          if (!t.confirmationId) return false;
          if (t.status === 'completed' || t.status === 'skipped') return false;
          if (t.status === 'missed' && t.rawStatus === 'missed') return false;
          if (t.snoozedUntil) {
            const snoozeMs = Date.parse(t.snoozedUntil);
            if (!Number.isNaN(snoozeMs) && nowMs < snoozeMs) return false;
          }
          return true;
        })
        .map((t) => `${t.kind}:${t.confirmationId}`)
    );
    setActivePopups((prev) => prev.filter((p) => actionableSet.has(`${p.kind}:${p.confirmationId}`)));
  }, [timeline]);

  if (user?.role !== 'patient' || activePopups.length === 0) {
    return null;
  }

  const current = activePopups[0];

  const handleComplete = async () => {
    setBusyKey(current.dedupKey);
    try {
      if (current.kind === 'food') {
        await apiFetch(`/api/food-reminders/${current.confirmationId}/confirm`, {
          method: 'POST',
          body: JSON.stringify({ status: 'completed' }),
        });
      } else {
        await apiFetch(`/api/medicines/${current.confirmationId}/confirm`, {
          method: 'POST',
          body: JSON.stringify({ status: 'taken' }),
        });
      }
      setActivePopups((prev) => prev.filter((p) => p.confirmationId !== current.confirmationId));
      await refreshWorkspace();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSnooze = async (minutes: 10 | 15 | 30) => {
    setBusyKey(current.dedupKey);
    try {
      const endpoint =
        current.kind === 'food'
          ? `/api/food-reminders/${current.confirmationId}/snooze`
          : `/api/medicines/${current.confirmationId}/snooze`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ minutes }),
      });
      setShowSnoozeOptions(false);
      setActivePopups((prev) => prev.filter((p) => p.confirmationId !== current.confirmationId));
      await refreshWorkspace();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSkipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey(current.dedupKey);
    try {
      const endpoint =
        current.kind === 'food'
          ? `/api/food-reminders/${current.confirmationId}/confirm`
          : `/api/medicines/${current.confirmationId}/confirm`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          status: 'skipped',
          reason: skipReason.trim() || 'Skipped from smart notification',
        }),
      });
      setSkippingKey(null);
      setSkipReason('');
      setActivePopups((prev) => prev.filter((p) => p.confirmationId !== current.confirmationId));
      await refreshWorkspace();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="mb-6 bg-white border-2 border-teal-500 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                {current.kind === 'medicine' ? 'Approved Medicine Notification' : 'Daily Food Notification'}
              </span>
              <span className="text-xs font-mono-tabular text-slate-500">{current.scheduledTime}</span>
              {activePopups.length > 1 && (
                <span className="text-[11px] font-mono-tabular text-amber-700">
                  +{activePopups.length - 1} more due
                </span>
              )}
            </div>
            <div className="text-sm font-bold text-slate-900 mt-0.5">{current.message}</div>
            <div className="text-xs text-slate-600 mt-0.5">{current.detailLine}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busyKey === current.dedupKey}
            onClick={handleComplete}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Mark as Completed
          </button>
          <button
            type="button"
            disabled={busyKey === current.dedupKey}
            onClick={() => setShowSnoozeOptions((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            Remind Me Later
          </button>
          {showSnoozeOptions && (
            <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-lg p-1">
              {([10, 15, 30] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  disabled={busyKey === current.dedupKey}
                  onClick={() => handleSnooze(mins)}
                  className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-white hover:bg-amber-100 border border-amber-200 rounded"
                >
                  {mins}m
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={busyKey === current.dedupKey}
            onClick={() => setSkippingKey(skippingKey === current.dedupKey ? null : current.dedupKey)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Skip with Reason
          </button>
          <button
            type="button"
            aria-label="Dismiss notification banner"
            onClick={() => setActivePopups((prev) => prev.filter((p) => p.confirmationId !== current.confirmationId))}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {skippingKey === current.dedupKey && (
        <form onSubmit={handleSkipSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
          <input
            type="text"
            required
            placeholder="Reason for skipping (e.g. Fasting, Doctor advised, Not hungry)"
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
            className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            disabled={busyKey === current.dedupKey}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg whitespace-nowrap"
          >
            Confirm Skip
          </button>
        </form>
      )}
    </div>
  );
};
