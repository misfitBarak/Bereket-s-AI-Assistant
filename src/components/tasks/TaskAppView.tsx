"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Check,
  Plus,
  Calendar,
  Repeat,
  User,
  Clock,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MapPin,
  Sparkles,
  Flag,
  Search,
  Archive,
  RotateCcw,
  CheckSquare,
  Trash2,
  X,
} from "lucide-react";
import { TaskItem, TeamMemberItem, WorkspaceType } from "@/types";
import { parseSubtasks } from "@/components/tasks/TaskModal";

interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  isAllDay: boolean;
  htmlLink?: string;
}

interface TaskAppViewProps {
  mode: "today" | "upcoming";
  onOpenTaskModal: (task?: Partial<TaskItem>, workspace?: WorkspaceType) => void;
  onOpenAssistant: () => void;
  onOpenSettings: () => void;
}

export const TaskAppView: React.FC<TaskAppViewProps> = ({
  mode,
  onOpenTaskModal,
  onOpenAssistant,
  onOpenSettings,
}) => {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [team, setTeam] = useState<TeamMemberItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  // Quick-add state (Todoist / Google Tasks style)
  const [quickTitle, setQuickTitle] = useState("");
  const [quickWhen, setQuickWhen] = useState<"today" | "tomorrow" | "custom" | "none">(
    mode === "upcoming" ? "tomorrow" : "today"
  );
  const [quickCustomDate, setQuickCustomDate] = useState<string>("");
  const [quickRepeat, setQuickRepeat] = useState<string>("");
  const [quickCustomRepeat, setQuickCustomRepeat] = useState<string>("");
  const [quickSubmitting, setQuickSubmitting] = useState(false);
  const quickDateInputRef = useRef<HTMLInputElement>(null);
  const quickTitleInputRef = useRef<HTMLInputElement>(null);

  // Helper to format local YYYY-MM-DD without UTC timezone drift
  const toLocalYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  // Selected day in the interactive week strip (defaults to local Today)
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => toLocalYMD(new Date()));
  // Upcoming view filter & search (null = default schedule view)
  const [upcomingFilter, setUpcomingFilter] = useState<
    "personal" | "work" | "judge_yitay" | "recurring" | "completed" | "archived" | null
  >(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Low-friction multi-select & Undo toast
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [undoToast, setUndoToast] = useState<{
    message: string;
    ids: string[];
    undoAction: "reopen" | "complete" | "restore";
  } | null>(null);

  // Quick Calendar Event inline form
  const [showCalForm, setShowCalForm] = useState(false);
  const [calTitle, setCalTitle] = useState("");
  const [calStart, setCalStart] = useState("");
  const [calSaving, setCalSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tasksRes, teamRes, calRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/team"),
        fetch("/api/calendar/events"),
      ]);

      const tasksData = await tasksRes.json();
      if (tasksData.success) {
        setTasks((tasksData.tasks || []).filter((t: TaskItem) => t.workspace !== "client_work"));
      }

      const teamData = await teamRes.json();
      if (teamData.success) {
        setTeam(teamData.members || teamData.team || []);
      }

      const calData = await calRes.json();
      if (calData.success) {
        setCalendarConnected(Boolean(calData.status?.connected));
        setCalendarEvents(calData.events || []);
      }
    } catch (err) {
      console.error("Failed to load tasks:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setQuickWhen(mode === "upcoming" ? "tomorrow" : "today");
  }, [mode]);

  // Focus quick-add input when opened from Android widget "+ Add"
  useEffect(() => {
    if (typeof window === "undefined") return;
    const focusIfRequested = () => {
      setTimeout(() => {
        quickTitleInputRef.current?.focus();
      }, 150);
    };
    const params = new URLSearchParams(window.location.search);
    if (params.get("add") === "1") {
      focusIfRequested();
    }
    window.addEventListener("gsd:focus-add", focusIfRequested);
    return () => window.removeEventListener("gsd:focus-add", focusIfRequested);
  }, []);

  // Sync Today's tasks to Android Home Screen Widget when running inside APK
  useEffect(() => {
    if (loading || typeof window === "undefined") return;
    const bridge = (window as any).GsdWidgetBridge;
    if (!bridge || typeof bridge.updateTodayTasks !== "function") return;
    try {
      const nowLocal = new Date();
      const ymd = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, "0")}-${String(
        nowLocal.getDate()
      ).padStart(2, "0")}`;
      const todayAll = tasks.filter(
        (t) =>
          t.status !== "archived" &&
          t.dueDate &&
          toLocalYMD(new Date(t.dueDate)) === ymd
      );
      const activeFirst = [
        ...todayAll.filter((t) => t.status !== "completed"),
        ...todayAll.filter((t) => t.status === "completed"),
      ];
      const doneCount = todayAll.filter((t) => t.status === "completed").length;
      bridge.updateTodayTasks(
        JSON.stringify({
          date: ymd,
          total: todayAll.length,
          completed: doneCount,
          tasks: activeFirst.slice(0, 5).map((t) => ({
            title: t.title,
            done: t.status === "completed",
          })),
        })
      );
    } catch {}
  }, [tasks, loading]);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
  const endOfTomorrow = new Date(endOfToday);
  endOfTomorrow.setDate(endOfTomorrow.getDate() + 1);

  const todayStr = toLocalYMD(startOfToday);
  const tomorrowStr = toLocalYMD(startOfTomorrow);

  // 5-day interactive date strip anchored to local today
  const weekDays = Array.from({ length: 5 }, (_, idx) => {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() + idx);
    return {
      iso: toLocalYMD(d),
      dayShort: d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
      dayNum: d.getDate(),
      isToday: idx === 0,
    };
  });

  const activeTasks = tasks.filter((t) => t.status !== "completed" && t.status !== "archived");
  const completedTasks = tasks.filter((t) => t.status === "completed");
  const archivedTasks = tasks.filter((t) => t.status === "archived");

  const overdueTasks = activeTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate) < startOfToday
  );
  const selectedDayTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return false;
    return toLocalYMD(new Date(t.dueDate)) === selectedDateStr;
  });
  const tomorrowTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return false;
    const d = new Date(t.dueDate);
    return d >= startOfTomorrow && d <= endOfTomorrow;
  });
  const laterTasks = activeTasks.filter((t) => {
    if (!t.dueDate) return false;
    return new Date(t.dueDate) > endOfTomorrow;
  });
  const recurringTasks = activeTasks.filter((t) => Boolean(t.recurringSchedule));

  const selectedDayEvents = calendarEvents.filter((ev) => {
    if (!ev.start) return false;
    return toLocalYMD(new Date(ev.start)) === selectedDateStr;
  });

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || quickSubmitting) return;

    setQuickSubmitting(true);
    try {
      const dueDate =
        quickWhen === "today"
          ? new Date(todayStr + "T12:00:00").toISOString()
          : quickWhen === "tomorrow"
          ? new Date(tomorrowStr + "T12:00:00").toISOString()
          : quickWhen === "custom" && quickCustomDate
          ? new Date(quickCustomDate + "T12:00:00").toISOString()
          : null;

      const resolvedRepeat =
        quickRepeat === "__custom__"
          ? quickCustomRepeat.trim() || null
          : quickRepeat || null;

      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: quickTitle.trim(),
          workspace: "personal_projects",
          priority: "medium",
          dueDate,
          recurringSchedule: resolvedRepeat,
          assignedTo: null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setQuickTitle("");
        setQuickRepeat("");
        setQuickCustomRepeat("");
        setQuickCustomDate("");
        setQuickWhen(mode === "upcoming" ? "tomorrow" : "today");
        await loadData();
      }
    } finally {
      setQuickSubmitting(false);
    }
  };

  const showUndo = (message: string, ids: string[], undoAction: "reopen" | "complete" | "restore") => {
    setUndoToast({ message, ids, undoAction });
    setTimeout(() => {
      setUndoToast((curr) => (curr && curr.message === message ? null : curr));
    }, 6000);
  };

  const handleBulkAction = async (
    action: "complete" | "reopen" | "archive" | "restore" | "reschedule" | "delete",
    targetIds: string[] = selectedIds,
    dueDate?: string | null
  ) => {
    if (targetIds.length === 0) return;
    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: targetIds, action, dueDate }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedIds([]);
        setSelectMode(false);
        if (action === "complete") showUndo(`Completed ${targetIds.length} task(s)`, targetIds, "reopen");
        if (action === "archive") showUndo(`Archived ${targetIds.length} task(s)`, targetIds, "restore");
        if (action === "reschedule") showUndo(`Rescheduled ${targetIds.length} task(s)`, targetIds, "reopen");
        await loadData();
      }
    } catch (err) {
      console.error("Bulk action failed:", err);
    }
  };

  const handleToggleComplete = async (task: TaskItem) => {
    const isCompleting = task.status !== "completed";
    const nextStatus = isCompleting ? "completed" : "todo";
    // Optimistic update
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, status: nextStatus, completedAt: isCompleting ? new Date().toISOString() : null }
          : t
      )
    );
    try {
      await fetch("/api/tasks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: nextStatus }),
      });
      if (isCompleting) {
        showUndo(`Completed "${task.title}"`, [task.id], "reopen");
      }
      await loadData();
    } catch {
      await loadData();
    }
  };

  const handleQuickAddCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim() || !calStart) return;
    setCalSaving(true);
    try {
      const res = await fetch("/api/calendar/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: calTitle.trim(), startTime: calStart }),
      });
      const data = await res.json();
      if (data.success) {
        setCalTitle("");
        setCalStart("");
        setShowCalForm(false);
        await loadData();
      }
    } finally {
      setCalSaving(false);
    }
  };

  const formatShortDate = (iso?: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    const str = d.toISOString().split("T")[0];
    if (str === todayStr) return "Today";
    if (str === tomorrowStr) return "Tomorrow";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const formatEventTime = (iso: string, isAllDay: boolean) => {
    if (!iso) return "";
    if (isAllDay) return "All day";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };

  const priorityBorder = (p: string) => {
    if (p === "urgent") return "border-red-500 text-red-500";
    if (p === "high") return "border-amber-500 text-amber-500";
    if (p === "medium") return "border-blue-500 text-blue-500";
    return "border-slate-400 text-slate-400";
  };

  const formatCompletedAt = (iso?: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const leftAccentColor = (task: TaskItem, isOverdue: boolean) => {
    if (task.status === "completed" || task.status === "archived") return "bg-slate-400/40";
    if (isOverdue || task.priority === "urgent") return "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.65)]";
    if (task.priority === "high") return "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]";
    if (task.recurringSchedule) return "bg-violet-500 shadow-[0_0_12px_rgba(139,92,246,0.65)]";
    if (task.workspace === "personal_projects") return "bg-lime-400 shadow-[0_0_12px_rgba(163,230,53,0.6)]";
    return "bg-indigo-400 shadow-[0_0_12px_rgba(129,140,248,0.6)]";
  };

  const renderTaskRow = (task: TaskItem, isOverdue = false) => {
    const isDone = task.status === "completed";
    const isArchived = task.status === "archived";
    const dateLabel = formatShortDate(task.dueDate);
    const doneLabel = (isDone || isArchived) ? formatCompletedAt(task.completedAt) : null;
    const isSelected = selectedIds.includes(task.id);
    const subtasks = parseSubtasks(task.description);
    const doneSubtasks = subtasks.filter((s) => s.done).length;

    return (
      <div
        key={task.id}
        className={`group relative overflow-hidden flex items-start gap-3.5 pl-4 pr-3.5 py-3.5 rounded-3xl transition ${
          isSelected
            ? "liquid-glass ring-1 ring-indigo-400/60"
            : "liquid-glass hover:border-white/20"
        }`}
      >
        {/* Colored Left Accent Strip */}
        <span
          className={`absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full ${leftAccentColor(
            task,
            isOverdue
          )}`}
        />
        {selectMode ? (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => toggleSelectId(task.id)}
            className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0 cursor-pointer"
          />
        ) : (
          <button
            onClick={() => (isArchived ? handleBulkAction("restore", [task.id]) : handleToggleComplete(task))}
            aria-label={isArchived ? "Restore task" : isDone ? "Mark incomplete" : "Mark complete"}
            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
              isDone || isArchived
                ? "bg-blue-600 border-blue-600 text-white"
                : `${priorityBorder(task.priority)} hover:bg-blue-500/10`
            }`}
          >
            {(isDone || isArchived) && <Check className="w-3 h-3 stroke-[3]" />}
          </button>
        )}

        <div
          onClick={() => (selectMode ? toggleSelectId(task.id) : onOpenTaskModal(task))}
          className="flex-1 min-w-0 cursor-pointer"
        >
          <div
            className={`text-sm leading-snug ${
              isDone || isArchived
                ? "line-through text-slate-400 dark:text-slate-500"
                : "text-slate-900 dark:text-slate-100 font-medium"
            }`}
          >
            {task.title}
          </div>

          {(dateLabel || doneLabel || subtasks.length > 0 || task.recurringSchedule || task.priority === "urgent" || task.priority === "high") && (
            <div className="flex flex-wrap items-center gap-2.5 mt-1 text-[11px]">
              {subtasks.length > 0 && (
                <span className="inline-flex items-center gap-1 text-indigo-500 dark:text-indigo-300 font-medium">
                  <CheckSquare className="w-3 h-3" />
                  {doneSubtasks}/{subtasks.length}
                </span>
              )}
              {doneLabel && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3 h-3" />
                  Done {doneLabel}
                </span>
              )}

              {dateLabel && !isDone && !isArchived && (
                <span
                  className={`inline-flex items-center gap-1 ${
                    isOverdue
                      ? "text-red-500 font-medium"
                      : dateLabel === "Today"
                      ? "text-emerald-600 dark:text-emerald-400 font-medium"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  {dateLabel}
                </span>
              )}

              {task.recurringSchedule && (
                <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400">
                  <Repeat className="w-3 h-3" />
                  {task.recurringSchedule}
                </span>
              )}

              {(task.priority === "urgent" || task.priority === "high") && !isDone && !isArchived && (
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    task.priority === "urgent" ? "text-red-500" : "text-amber-500"
                  }`}
                >
                  <Flag className="w-3 h-3" />
                  {task.priority}
                </span>
              )}
            </div>
          )}
        </div>

        {!selectMode && isDone && (
          <button
            onClick={() => handleBulkAction("archive", [task.id])}
            title="Archive task"
            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition shrink-0"
          >
            <Archive className="w-3.5 h-3.5" />
          </button>
        )}

        {!selectMode && isArchived && (
          <button
            onClick={() => handleBulkAction("restore", [task.id])}
            title="Restore to active"
            className="px-2 py-1 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Restore
          </button>
        )}
      </div>
    );
  };

  // Upcoming view filtered tasks (search across active, completed, archived + filter pills)
  const filteredUpcomingTasks = (() => {
    const q = searchQuery.trim().toLowerCase();
    let base =
      upcomingFilter === "completed"
        ? completedTasks
        : upcomingFilter === "archived"
        ? archivedTasks
        : q
        ? tasks
        : activeTasks;

    if (upcomingFilter === "personal") base = base.filter((t) => t.workspace === "personal_projects");
    if (upcomingFilter === "work") base = base.filter((t) => t.workspace === "abbay_tv");
    if (upcomingFilter === "judge_yitay") {
      base = base.filter(
        (t) =>
          (t.workspace as string) === "judge_yitay" ||
          t.title.toLowerCase().includes("judge") ||
          t.title.toLowerCase().includes("yitay") ||
          (t.tags && t.tags.toLowerCase().includes("yitay"))
      );
    }
    if (upcomingFilter === "recurring") base = base.filter((t) => Boolean(t.recurringSchedule));
    if (q) {
      base = base.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q)) ||
          (t.tags && t.tags.toLowerCase().includes(q))
      );
    }
    return base;
  })();

  const headingText = mode === "today" ? "Today" : "Upcoming";

  const subHeadingText =
    mode === "today"
      ? now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
      : `Tomorrow, recurring & all tasks (${activeTasks.length} active)`;

  const selectedDayCompletedCount = completedTasks.filter((t) => {
    const refDate = t.dueDate || t.completedAt;
    if (!refDate) return false;
    return toLocalYMD(new Date(refDate)) === selectedDateStr;
  }).length;
  const selectedDayTotal = selectedDayTasks.length + selectedDayCompletedCount;
  const completionPercent =
    selectedDayTotal > 0 ? Math.round((selectedDayCompletedCount / selectedDayTotal) * 100) : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionPercent / 100) * ringCircumference;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Clean Page Header */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {headingText}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subHeadingText}</p>
          </div>
        </div>

        {/* Low-Friction Bulk Action Bar */}
        {selectMode && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-blue-600 text-white text-xs shadow-md">
            <span className="font-semibold pl-1">{selectedIds.length} selected</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => handleBulkAction("complete")}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-medium"
              >
                Complete
              </button>
              <button
                onClick={() => handleBulkAction("reschedule", selectedIds, new Date(todayStr + "T12:00:00").toISOString())}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-medium"
              >
                Today
              </button>
              <button
                onClick={() => handleBulkAction("reschedule", selectedIds, new Date(tomorrowStr + "T12:00:00").toISOString())}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-medium"
              >
                Tomorrow
              </button>
              <button
                onClick={() => handleBulkAction("archive")}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-medium"
              >
                Archive
              </button>
              <button
                onClick={() => handleBulkAction("delete")}
                className="px-2.5 py-1 rounded-lg bg-red-500/80 hover:bg-red-500 font-medium inline-flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Delete
              </button>
            </div>
          </div>
        )}

        {/* TODAY TOP: Large Floating Percentage Completion Ring (no rectangular card behind it) */}
        {mode === "today" && (
          <div className="py-2 flex items-center justify-center">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-44 h-44 -rotate-90 drop-shadow-[0_0_18px_rgba(139,92,246,0.55)]" viewBox="0 0 112 112">
                <defs>
                  <linearGradient id="gsdRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#c084fc" />
                    <stop offset="50%" stopColor="#8b5cf6" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="9"
                  className="text-slate-200 dark:text-white/[0.08]"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#gsdRingGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {completionPercent}%
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedDayCompletedCount}/{selectedDayTotal} done
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Glass Quick-Add Card (Today only — Upcoming is for searching & archiving) */}
        {mode === "today" && (
        <form
          onSubmit={handleQuickAdd}
          className="rounded-3xl liquid-glass p-4 space-y-3"
        >
          <div className="flex items-center gap-2.5">
            <Plus className="w-5 h-5 text-blue-500 shrink-0" />
            <input
              ref={quickTitleInputRef}
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Add a task..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
            {quickTitle.trim() && (
              <button
                type="submit"
                disabled={quickSubmitting}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition disabled:opacity-50"
              >
                Add
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pl-7">
            <button
              type="button"
              onClick={() => setQuickWhen(quickWhen === "today" ? "none" : "today")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                quickWhen === "today"
                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/30"
                  : "liquid-glass-chip text-slate-600 dark:text-slate-400"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setQuickWhen(quickWhen === "tomorrow" ? "none" : "tomorrow")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                quickWhen === "tomorrow"
                  ? "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-400/30"
                  : "liquid-glass-chip text-slate-600 dark:text-slate-400"
              }`}
            >
              Tomorrow
            </button>

            <div className="relative inline-flex">
              <button
                type="button"
                onClick={() => {
                  const el = quickDateInputRef.current;
                  if (!el) return;
                  try {
                    if (typeof el.showPicker === "function") {
                      el.showPicker();
                    } else {
                      el.focus();
                      el.click();
                    }
                  } catch {
                    el.focus();
                    el.click();
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  quickWhen === "custom" && quickCustomDate
                    ? "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-400/30"
                    : "liquid-glass-chip text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span>
                  {quickWhen === "custom" && quickCustomDate
                    ? new Date(quickCustomDate + "T12:00:00").toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })
                    : "Pick Date"}
                </span>
              </button>
              <input
                ref={quickDateInputRef}
                type="date"
                value={quickCustomDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuickCustomDate(val);
                  setQuickWhen(val ? "custom" : "none");
                }}
                aria-label="Pick task due date"
                tabIndex={-1}
                className="opacity-0 pointer-events-none absolute inset-0 w-full h-full"
              />
            </div>

            <select
              value={quickRepeat}
              onChange={(e) => setQuickRepeat(e.target.value)}
              className="px-2 py-1 rounded-lg liquid-glass-chip text-slate-600 dark:text-slate-300 text-[11px] font-medium focus:outline-none"
            >
              <option value="">No repeat</option>
              <option value="Daily">↻ Daily</option>
              <option value="Every Monday">↻ Every Monday</option>
              <option value="Weekly">↻ Weekly</option>
              <option value="Monthly">↻ Monthly</option>
              <option value="__custom__">↻ Custom...</option>
            </select>

            {quickRepeat === "__custom__" && (
              <input
                type="text"
                value={quickCustomRepeat}
                onChange={(e) => setQuickCustomRepeat(e.target.value)}
                placeholder="e.g. Every 3 days"
                className="px-2.5 py-1 rounded-lg liquid-glass-chip text-slate-700 dark:text-slate-200 placeholder-slate-400 text-[11px] focus:outline-none w-32"
              />
            )}
          </div>
        </form>
        )}

        {/* TODAY VIEW */}
        {mode === "today" && (
          <div className="space-y-5">
            {/* Subtle Current-Time Indicator Line */}
            {selectedDateStr === todayStr && (
              <div className="flex items-center gap-2.5 px-1">
                <span className="px-2.5 py-0.5 rounded-full liquid-glow-pill text-white text-[10px] font-bold">
                  {now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })}
                </span>
                <div className="flex-1 h-[1.5px] bg-gradient-to-r from-indigo-500/80 via-violet-500/40 to-transparent" />
              </div>
            )}

            {overdueTasks.length > 0 && selectedDateStr === todayStr && (
              <section className="space-y-2">
                <div className="px-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-500">
                    Overdue ({overdueTasks.length})
                  </span>
                  <button
                    onClick={() =>
                      handleBulkAction(
                        "reschedule",
                        overdueTasks.map((t) => t.id),
                        new Date(todayStr + "T12:00:00").toISOString()
                      )
                    }
                    className="text-[11px] font-medium text-indigo-500 dark:text-indigo-400 hover:underline"
                  >
                    Move all to Today
                  </button>
                </div>
                <div className="space-y-2">
                  {overdueTasks.map((t) => renderTaskRow(t, true))}
                </div>
              </section>
            )}

            <section className="space-y-2">
              <div className="px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {selectedDateStr === todayStr
                  ? `Today's Tasks (${selectedDayTasks.length})`
                  : selectedDateStr === tomorrowStr
                  ? `Tomorrow's Tasks (${selectedDayTasks.length})`
                  : `${selectedDateStr} (${selectedDayTasks.length})`}
              </div>
              {loading ? (
                <div className="px-3 py-6 text-xs text-slate-400">Loading tasks...</div>
              ) : selectedDayTasks.length === 0 ? (
                <div className="p-6 rounded-3xl liquid-glass-soft text-center text-xs text-slate-400">
                  Nothing scheduled for this day. Type above to add a task.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedDayTasks.map((t) => renderTaskRow(t))}
                </div>
              )}
            </section>

            {/* Calendar Section Below: 5-Day Date Strip + Google Calendar */}
            <section className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
              <div className="grid grid-cols-5 gap-2 p-2 rounded-3xl liquid-glass-soft">
                {weekDays.map((day) => {
                  const isSelectedDay = day.iso === selectedDateStr;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => {
                        setSelectedDateStr(day.iso);
                        setQuickWhen(day.iso === tomorrowStr ? "tomorrow" : "today");
                      }}
                      className={`py-2 rounded-2xl flex flex-col items-center justify-center transition ${
                        isSelectedDay
                          ? "liquid-glow-pill text-white"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                      }`}
                    >
                      <span className="text-[10px] font-semibold tracking-wider opacity-80">
                        {day.dayShort}
                      </span>
                      <span className="text-sm font-bold mt-0.5">{day.dayNum}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between px-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                  Google Calendar Today
                </span>
                {calendarConnected ? (
                  <button
                    onClick={() => setShowCalForm((v) => !v)}
                    className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    + Add Event
                  </button>
                ) : (
                  <button
                    onClick={onOpenSettings}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Connect Google Calendar
                  </button>
                )}
              </div>

              {showCalForm && (
                <form
                  onSubmit={handleQuickAddCalendar}
                  className="p-3 rounded-2xl liquid-glass flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    required
                    placeholder="Event title"
                    value={calTitle}
                    onChange={(e) => setCalTitle(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-xl liquid-glass-chip text-xs"
                  />
                  <input
                    type="datetime-local"
                    required
                    value={calStart}
                    onChange={(e) => setCalStart(e.target.value)}
                    className="px-3 py-1.5 rounded-xl liquid-glass-chip text-xs"
                  />
                  <button
                    type="submit"
                    disabled={calSaving}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm"
                  >
                    {calSaving ? "Saving..." : "Save"}
                  </button>
                </form>
              )}

              {calendarConnected && (
                selectedDayEvents.length === 0 ? (
                  <div className="px-3 text-xs text-slate-400">No calendar events on this day.</div>
                ) : (
                  <div className="space-y-2">
                    {selectedDayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl liquid-glass-soft border-l-2 border-l-emerald-400"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {ev.summary}
                          </div>
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatEventTime(ev.start, ev.isAllDay)}
                            </span>
                            {ev.location && (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <MapPin className="w-3 h-3" />
                                {ev.location}
                              </span>
                            )}
                          </div>
                        </div>
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="text-slate-400 hover:text-emerald-500 p-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}
            </section>

            {/* Completed Today Toggle */}
            {completedTasks.length > 0 && (
              <div className="pt-2">
                <button
                  onClick={() => setShowCompleted((v) => !v)}
                  className="px-3 text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 inline-flex items-center gap-1"
                >
                  {showCompleted ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  Completed ({completedTasks.length})
                </button>
                {showCompleted && (
                  <div className="mt-1 space-y-0.5">
                    {completedTasks.slice(0, 10).map((t) => renderTaskRow(t))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* UPCOMING VIEW (with integrated search, archive, filters & team chips) */}
        {mode === "upcoming" && (
          <div className="space-y-4">
            {/* Compact Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search active, completed, or archived tasks..."
                className="w-full pl-9 pr-8 py-2.5 rounded-2xl liquid-glass-soft text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "personal", label: "Personal" },
                  { id: "work", label: "Abbay TV" },
                  { id: "judge_yitay", label: "Judge Yitay" },
                  { id: "recurring", label: "Recurring" },
                  { id: "completed", label: `Completed (${completedTasks.length})` },
                  { id: "archived", label: `Archived (${archivedTasks.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    setUpcomingFilter((prev) => (prev === f.id ? null : f.id));
                    setSelectedMember(null);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                    upcomingFilter === f.id && !selectedMember
                      ? "liquid-glow-pill text-white"
                      : "liquid-glass-chip text-slate-600 dark:text-slate-300 hover:border-white/20"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {upcomingFilter === "completed" && completedTasks.length > 0 && (
              <div className="flex justify-end px-1">
                <button
                  onClick={() => handleBulkAction("archive", completedTasks.map((t) => t.id))}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1"
                >
                  <Archive className="w-3.5 h-3.5" />
                  Archive all completed
                </button>
              </div>
            )}

            {upcomingFilter !== null || selectedMember || searchQuery.trim() ? (
              <div className="space-y-2">
                {filteredUpcomingTasks.length === 0 ? (
                  <div className="px-3 py-8 text-center text-xs text-slate-400">
                    No tasks match this filter.
                  </div>
                ) : (
                  filteredUpcomingTasks.map((t) => renderTaskRow(t))
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {/* Summary Category Cards (liquid glass with glowing left strips) */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setUpcomingFilter("personal")}
                    className="relative overflow-hidden text-left p-4 pl-5 rounded-3xl liquid-glass hover:border-white/20 transition"
                  >
                    <span className="absolute left-0 top-3.5 bottom-3.5 w-1 rounded-r-full bg-lime-400 shadow-[0_0_12px_rgba(163,230,53,0.65)]" />
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">Personal</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {activeTasks.filter((t) => t.workspace === "personal_projects").length} Tasks
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUpcomingFilter("work")}
                    className="relative overflow-hidden text-left p-4 pl-5 rounded-3xl liquid-glass hover:border-white/20 transition"
                  >
                    <span className="absolute left-0 top-3.5 bottom-3.5 w-1 rounded-r-full bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.65)]" />
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">Abbay TV</div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {activeTasks.filter((t) => t.workspace === "abbay_tv").length} Tasks
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUpcomingFilter("recurring")}
                    className="relative overflow-hidden text-left p-4 pl-5 rounded-3xl liquid-glass hover:border-white/20 transition"
                  >
                    <span className="absolute left-0 top-3.5 bottom-3.5 w-1 rounded-r-full bg-indigo-500 shadow-[0_0_12px_rgba(108,99,255,0.65)]" />
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">Recurring</div>
                    <div className="text-[11px] text-slate-400 mt-1">{recurringTasks.length} Routines</div>
                  </button>
                </div>

                <section className="space-y-2">
                  <div className="px-1 text-xs font-semibold text-indigo-400">
                    Tomorrow · {tomorrowStr} ({tomorrowTasks.length})
                  </div>
                  {tomorrowTasks.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-slate-400">No tasks due tomorrow.</div>
                  ) : (
                    <div className="space-y-2">
                      {tomorrowTasks.map((t) => renderTaskRow(t))}
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  <div className="px-1 text-xs font-semibold text-purple-400 inline-flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5" />
                    Recurring Routines ({recurringTasks.length})
                  </div>
                  {recurringTasks.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-slate-400">No recurring tasks set.</div>
                  ) : (
                    <div className="space-y-2">
                      {recurringTasks.map((t) => renderTaskRow(t))}
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  <div className="px-1 text-xs font-semibold text-slate-400">
                    Later ({laterTasks.length})
                  </div>
                  {laterTasks.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-slate-400">No later tasks scheduled.</div>
                  ) : (
                    <div className="space-y-2">
                      {laterTasks.map((t) => renderTaskRow(t))}
                    </div>
                  )}
                </section>

                {calendarConnected && (
                  <section className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="px-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      Google Calendar (Next 7 Days)
                    </div>
                    {calendarEvents.length === 0 ? (
                      <div className="px-3 text-xs text-slate-400">No upcoming events.</div>
                    ) : (
                      <div className="space-y-1.5 px-1">
                        {calendarEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl liquid-glass-soft"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {ev.summary}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {new Date(ev.start).toLocaleDateString("en-US", {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                })}{" "}
                                · {formatEventTime(ev.start, ev.isAllDay)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full liquid-glass text-slate-900 dark:text-white text-xs font-medium flex items-center gap-3">
          <span>{undoToast.message}</span>
          <button
            onClick={async () => {
              const toast = undoToast;
              setUndoToast(null);
              await handleBulkAction(toast.undoAction, toast.ids);
            }}
            className="text-blue-400 hover:text-blue-300 font-bold"
          >
            Undo
          </button>
          <button
            onClick={() => setUndoToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
