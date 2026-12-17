"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Bell, BellRing, CheckCircle2, Clock, Calendar, X, Volume2 } from "lucide-react";

interface ReminderToast {
  id: string;
  title: string;
  body: string;
  kind: "task" | "calendar" | "test";
}

export const ReminderManager: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [leadMinutes, setLeadMinutes] = useState<number>(15);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [toasts, setToasts] = useState<ReminderToast[]>([]);
  const [upcomingItems, setUpcomingItems] = useState<
    Array<{ id: string; title: string; subtitle: string; kind: "task" | "calendar" }>
  >([]);
  const notifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedEnabled = localStorage.getItem("gsd_reminders_enabled");
    if (savedEnabled !== null) setEnabled(savedEnabled === "true");

    const savedLead = localStorage.getItem("gsd_reminder_lead_mins");
    if (savedLead) setLeadMinutes(Number(savedLead) || 15);

    if ("Notification" in window) {
      setPermission(Notification.permission);
    } else {
      setPermission("unsupported");
    }

    try {
      const todayKey = new Date().toISOString().split("T")[0];
      const stored = localStorage.getItem(`gsd_notified_${todayKey}`);
      if (stored) {
        notifiedRef.current = new Set(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const markNotified = (id: string) => {
    notifiedRef.current.add(id);
    try {
      const todayKey = new Date().toISOString().split("T")[0];
      localStorage.setItem(
        `gsd_notified_${todayKey}`,
        JSON.stringify(Array.from(notifiedRef.current))
      );
    } catch {}
  };

  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.42);
    } catch {}
  };

  const triggerReminder = useCallback(
    (id: string, title: string, body: string, kind: "task" | "calendar" | "test") => {
      if (kind !== "test" && notifiedRef.current.has(id)) return;
      if (kind !== "test") markNotified(id);

      playChime();

      const toast: ReminderToast = { id: `${id}_${Date.now()}`, title, body, kind };
      setToasts((prev) => [toast, ...prev].slice(0, 4));

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 9000);

      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        try {
          new Notification(title, {
            body,
            icon: "/icon.png",
            tag: id,
          });
        } catch {}
      }
    },
    []
  );

  const checkReminders = useCallback(async () => {
    if (!enabled) return;

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const previewList: Array<{ id: string; title: string; subtitle: string; kind: "task" | "calendar" }> = [];

    try {
      const [tasksRes, calRes] = await Promise.all([
        fetch("/api/tasks").catch(() => null),
        fetch("/api/calendar/events?days=1").catch(() => null),
      ]);

      if (tasksRes && tasksRes.ok) {
        const tasksData = await tasksRes.json();
        const tasks = Array.isArray(tasksData.tasks) ? tasksData.tasks : [];
        const activeToday = tasks.filter(
          (t: any) =>
            t.status !== "completed" &&
            t.status !== "archived" &&
            t.dueDate &&
            String(t.dueDate).startsWith(todayStr)
        );
        const overdue = tasks.filter(
          (t: any) =>
            t.status !== "completed" &&
            t.status !== "archived" &&
            t.dueDate &&
            String(t.dueDate).slice(0, 10) < todayStr
        );

        activeToday.slice(0, 5).forEach((t: any) => {
          previewList.push({
            id: t.id,
            title: t.title,
            subtitle: "Due Today",
            kind: "task",
          });
        });

        if (activeToday.length > 0 && !notifiedRef.current.has(`daily_tasks_${todayStr}`)) {
          triggerReminder(
            `daily_tasks_${todayStr}`,
            `Today's Tasks (${activeToday.length})`,
            activeToday
              .slice(0, 3)
              .map((t: any) => `• ${t.title}`)
              .join("\n"),
            "task"
          );
        }

        if (overdue.length > 0 && !notifiedRef.current.has(`overdue_tasks_${todayStr}`)) {
          triggerReminder(
            `overdue_tasks_${todayStr}`,
            `${overdue.length} Overdue Task${overdue.length > 1 ? "s" : ""}`,
            overdue
              .slice(0, 3)
              .map((t: any) => `• ${t.title}`)
              .join("\n"),
            "task"
          );
        }
      }

      if (calRes && calRes.ok) {
        const calData = await calRes.json();
        const events = Array.isArray(calData.events) ? calData.events : [];
        const leadMs = leadMinutes * 60 * 1000;

        for (const ev of events) {
          if (!ev.start || ev.isAllDay) continue;
          const startMs = new Date(ev.start).getTime();
          const diffMs = startMs - now.getTime();
          const timeLabel = new Date(ev.start).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          });

          if (diffMs > -5 * 60 * 1000) {
            previewList.unshift({
              id: ev.id,
              title: ev.summary || "Calendar Event",
              subtitle: `Today at ${timeLabel}`,
              kind: "calendar",
            });
          }

          if (diffMs >= 0 && diffMs <= leadMs) {
            const minsLeft = Math.max(1, Math.round(diffMs / 60000));
            triggerReminder(
              `cal_${ev.id}_${todayStr}`,
              `Starting in ${minsLeft} min: ${ev.summary}`,
              `Scheduled for ${timeLabel}${ev.location ? ` • ${ev.location}` : ""}`,
              "calendar"
            );
          }
        }
      }

      setUpcomingItems(previewList.slice(0, 6));
    } catch {}
  }, [enabled, leadMinutes, triggerReminder]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      checkReminders();
    }, 3000);
    const interval = setInterval(checkReminders, 60000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [checkReminders]);

  const requestSystemPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      triggerReminder(
        "perm_granted",
        "GSD Reminders Enabled",
        "You will now receive reminders for upcoming tasks and Google Calendar events.",
        "test"
      );
    }
  };

  const toggleEnabled = () => {
    const next = !enabled;
    setEnabled(next);
    localStorage.setItem("gsd_reminders_enabled", String(next));
  };

  const handleLeadChange = (mins: number) => {
    setLeadMinutes(mins);
    localStorage.setItem("gsd_reminder_lead_mins", String(mins));
  };

  return (
    <>
      <div className="relative">
        <button
          onClick={() => setIsOpen((v) => !v)}
          title="Reminders & Notifications"
          className={`relative p-2 rounded-xl transition ${
            isOpen
              ? "bg-slate-200 dark:bg-slate-800 text-indigo-500 dark:text-indigo-300"
              : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          {enabled ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          {enabled && upcomingItems.length > 0 && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400" />
          )}
        </button>

        {isOpen && (
          <div className="absolute right-0 top-11 w-80 rounded-2xl bg-white/95 dark:bg-[#111422]/95 backdrop-blur-2xl border border-slate-200/80 dark:border-white/20 shadow-2xl p-4 z-50 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Reminders
                </h3>
              </div>
              <button
                type="button"
                onClick={toggleEnabled}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                  enabled
                    ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30"
                    : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                }`}
              >
                {enabled ? "On" : "Paused"}
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">System Alerts</span>
                {permission === "granted" ? (
                  <span className="text-emerald-500 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Allowed
                  </span>
                ) : permission === "unsupported" ? (
                  <span className="text-slate-400 text-[11px]">In-App Only</span>
                ) : (
                  <button
                    type="button"
                    onClick={requestSystemPermission}
                    className="px-2.5 py-1 rounded-lg liquid-glow-pill text-white text-[11px] font-semibold"
                  >
                    Allow Alerts
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Event Lead Time
                </span>
                <select
                  value={leadMinutes}
                  onChange={(e) => handleLeadChange(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[11px] focus:outline-none"
                >
                  <option value={5}>5 min before</option>
                  <option value={15}>15 min before</option>
                  <option value={30}>30 min before</option>
                  <option value={60}>1 hour before</option>
                </select>
              </div>
            </div>

            <div className="border-t border-slate-200/70 dark:border-white/10 pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Today&apos;s Queue
                </span>
                <button
                  type="button"
                  onClick={() =>
                    triggerReminder(
                      "test_reminder",
                      "GSD Reminder Test",
                      "Notifications and chime are working!",
                      "test"
                    )
                  }
                  className="text-[11px] text-indigo-500 dark:text-indigo-300 hover:underline flex items-center gap-1"
                >
                  <Volume2 className="w-3 h-3" /> Test
                </button>
              </div>

              {upcomingItems.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">No pending reminders for today.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {upcomingItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.06] flex items-center gap-2 text-xs"
                    >
                      {item.kind === "calendar" ? (
                        <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-slate-800 dark:text-slate-100 font-medium truncate">
                          {item.title}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating In-App Reminder Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl bg-white/95 dark:bg-[#111422]/95 backdrop-blur-2xl border border-indigo-400/35 shadow-2xl p-3.5 flex items-start gap-3 animate-fade-in"
            >
              <div className="w-8 h-8 rounded-xl liquid-glow-pill text-white flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white">{t.title}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 whitespace-pre-line">
                  {t.body}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
