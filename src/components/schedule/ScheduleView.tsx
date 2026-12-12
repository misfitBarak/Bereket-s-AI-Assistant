"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Repeat,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  User,
  Sparkles,
  MapPin,
} from "lucide-react";
import { TaskItem, WorkspaceType } from "@/types";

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

interface ScheduleViewProps {
  onOpenTaskModal: (task?: Partial<TaskItem>, workspace?: WorkspaceType) => void;
  onNavigateTab: (tab: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  onOpenTaskModal,
  onNavigateTab,
}) => {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarEmail, setCalendarEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<"today" | "tomorrow" | "recurring" | "calendar">("today");

  // Quick Add Calendar Event modal/inline form
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventSummary, setEventSummary] = useState("");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventFeedback, setEventFeedback] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const [tasksRes, calRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/calendar/events"),
      ]);

      const tasksData = await tasksRes.json();
      if (tasksData.success) {
        setTasks(
          (tasksData.tasks || []).filter(
            (t: TaskItem) => t.workspace !== "client_work" && t.status !== "completed"
          )
        );
      }

      const calData = await calRes.json();
      if (calData.success) {
        setCalendarConnected(Boolean(calData.status?.connected));
        setCalendarEmail(calData.status?.email || null);
        setCalendarEvents(calData.events || []);
      }
    } catch (err) {
      console.error("Failed to load schedule:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = tomorrowDate.toISOString().split("T")[0];

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);
  const endOfTomorrow = new Date(endOfToday);
  endOfTomorrow.setDate(endOfTomorrow.getDate() + 1);

  const todayTasks = tasks.filter((t) => {
    if (!t.dueDate) return false;
    const d = new Date(t.dueDate);
    return d >= startOfToday && d <= endOfToday;
  });

  const overdueTasks = tasks.filter((t) => {
    if (!t.dueDate) return false;
    return new Date(t.dueDate) < startOfToday;
  });

  const tomorrowTasks = tasks.filter((t) => {
    if (!t.dueDate) return false;
    const d = new Date(t.dueDate);
    return d >= startOfTomorrow && d <= endOfTomorrow;
  });

  const recurringTasks = tasks.filter((t) => Boolean(t.recurringSchedule));

  const toggleComplete = async (task: TaskItem) => {
    try {
      await fetch("/api/tasks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: "completed" }),
      });
      await loadSchedule();
    } catch (err) {
      console.error("Failed to complete task:", err);
    }
  };

  const handleCreateCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventStart) return;

    setCreatingEvent(true);
    setEventFeedback(null);
    try {
      const res = await fetch("/api/calendar/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: eventSummary.trim(),
          startTime: eventStart,
          endTime: eventEnd || undefined,
          location: eventLocation.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEventSummary("");
        setEventStart("");
        setEventEnd("");
        setEventLocation("");
        setShowEventForm(false);
        setEventFeedback("Event added to Google Calendar.");
        await loadSchedule();
      } else {
        setEventFeedback(data.error || "Failed to add Google Calendar event.");
      }
    } catch {
      setEventFeedback("Failed to connect to calendar endpoint.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const formatEventTime = (iso: string, isAllDay: boolean) => {
    if (!iso) return "";
    if (isAllDay) return "All day";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const renderTaskRow = (task: TaskItem, isOverdue = false) => (
    <div
      key={task.id}
      className={`p-3.5 rounded-xl border transition flex items-start justify-between gap-3 ${
        isOverdue
          ? "bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-900/50"
          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700"
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <button
          onClick={() => toggleComplete(task)}
          title="Mark completed"
          className="mt-0.5 text-slate-400 hover:text-emerald-500 transition shrink-0"
        >
          <Circle className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <button
            onClick={() => onOpenTaskModal(task)}
            className="text-left font-semibold text-sm text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition block truncate max-w-full"
          >
            {task.title}
          </button>

          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span
              className={`px-2 py-0.5 rounded-full font-semibold uppercase ${
                task.priority === "urgent"
                  ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                  : task.priority === "high"
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {task.priority}
            </span>

            {task.assignedTo && (
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium">
                <User className="w-3 h-3" />
                {task.assignedTo}
              </span>
            )}

            {task.recurringSchedule && (
              <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 font-medium">
                <Repeat className="w-3 h-3" />
                {task.recurringSchedule}
              </span>
            )}

            {task.dueDate && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(task.dueDate).toISOString().split("T")[0]}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 pb-24 md:pb-8">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => setActiveFilter("today")}
          className={`p-4 rounded-2xl border text-left transition ${
            activeFilter === "today"
              ? "bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-600/20"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Today</div>
          <div className="text-2xl font-extrabold mt-1">{todayTasks.length}</div>
          <div className="text-[11px] opacity-80 mt-0.5">
            {overdueTasks.length > 0 ? `+ ${overdueTasks.length} overdue` : "Due today"}
          </div>
        </button>

        <button
          onClick={() => setActiveFilter("tomorrow")}
          className={`p-4 rounded-2xl border text-left transition ${
            activeFilter === "tomorrow"
              ? "bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-600/20"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Tomorrow</div>
          <div className="text-2xl font-extrabold mt-1">{tomorrowTasks.length}</div>
          <div className="text-[11px] opacity-80 mt-0.5">{tomorrowStr}</div>
        </button>

        <button
          onClick={() => setActiveFilter("recurring")}
          className={`p-4 rounded-2xl border text-left transition ${
            activeFilter === "recurring"
              ? "bg-purple-600 text-white border-purple-600 shadow-lg shadow-purple-600/20"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Recurring</div>
          <div className="text-2xl font-extrabold mt-1">{recurringTasks.length}</div>
          <div className="text-[11px] opacity-80 mt-0.5">Routines & habits</div>
        </button>

        <button
          onClick={() => setActiveFilter("calendar")}
          className={`p-4 rounded-2xl border text-left transition ${
            activeFilter === "calendar"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-lg shadow-emerald-600/20"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Google Calendar</div>
          <div className="text-2xl font-extrabold mt-1">
            {calendarConnected ? calendarEvents.length : "Off"}
          </div>
          <div className="text-[11px] opacity-80 mt-0.5 truncate">
            {calendarConnected ? calendarEmail || "Connected" : "Tap to connect"}
          </div>
        </button>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              onOpenTaskModal(
                {
                  dueDate: activeFilter === "tomorrow" ? tomorrowStr : todayStr,
                  recurringSchedule: activeFilter === "recurring" ? "Daily" : undefined,
                  workspace: "personal_projects",
                },
                "personal_projects"
              )
            }
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            {activeFilter === "tomorrow"
              ? "Add Tomorrow Task"
              : activeFilter === "recurring"
              ? "Add Recurring Task"
              : "Add Today Task"}
          </button>

          {calendarConnected && (
            <button
              onClick={() => setShowEventForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Calendar className="w-4 h-4" />
              Add Calendar Event
            </button>
          )}
        </div>

        <button
          onClick={loadSchedule}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {eventFeedback && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
          {eventFeedback}
        </div>
      )}

      {/* Inline Add Google Calendar Event Form */}
      {showEventForm && (
        <form
          onSubmit={handleCreateCalendarEvent}
          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            New Google Calendar Event
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Event title (e.g. Dentist, Team Sync, Gym)"
              value={eventSummary}
              onChange={(e) => setEventSummary(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
            <input
              type="text"
              placeholder="Location (optional)"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Start Time</label>
              <input
                type="datetime-local"
                required
                value={eventStart}
                onChange={(e) => setEventStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">End Time (optional)</label>
              <input
                type="datetime-local"
                value={eventEnd}
                onChange={(e) => setEventEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEventForm(false)}
              className="px-3 py-1.5 rounded-xl text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingEvent}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {creatingEvent ? "Saving..." : "Save to Google Calendar"}
            </button>
          </div>
        </form>
      )}

      {/* Main Content Split: Tasks on left, Google Calendar on right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          {activeFilter === "today" && (
            <>
              {overdueTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Overdue ({overdueTasks.length})
                  </h3>
                  <div className="space-y-2">
                    {overdueTasks.map((t) => renderTaskRow(t, true))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-500" />
                  Today&apos;s Tasks ({todayTasks.length})
                </h3>
                {todayTasks.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                    Nothing due today. Ask AI Assistant to plan your day or add a task.
                  </div>
                ) : (
                  <div className="space-y-2">{todayTasks.map((t) => renderTaskRow(t))}</div>
                )}
              </section>
            </>
          )}

          {activeFilter === "tomorrow" && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-indigo-500" />
                Tomorrow&apos;s Tasks ({tomorrowTasks.length})
              </h3>
              {tomorrowTasks.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                  No tasks scheduled for tomorrow ({tomorrowStr}).
                </div>
              ) : (
                <div className="space-y-2">{tomorrowTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>
          )}

          {activeFilter === "recurring" && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Repeat className="w-4 h-4 text-purple-500" />
                Recurring Tasks & Routines ({recurringTasks.length})
              </h3>
              {recurringTasks.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                  No recurring tasks yet. Add one above or ask Gemini (e.g. &quot;Create a weekly Monday review task&quot;).
                </div>
              ) : (
                <div className="space-y-2">{recurringTasks.map((t) => renderTaskRow(t))}</div>
              )}
            </section>
          )}

          {activeFilter === "calendar" && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-emerald-500" />
                Upcoming Google Calendar Events (Next 7 Days)
              </h3>
              {!calendarConnected ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    Connect your Google Calendar in Settings so your assistant can read your schedule and add events.
                  </p>
                  <button
                    onClick={() => onNavigateTab("settings")}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Open Settings & Calendar
                  </button>
                </div>
              ) : calendarEvents.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                  No upcoming events on your primary Google Calendar for the next 7 days.
                </div>
              ) : (
                <div className="space-y-2">
                  {calendarEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {ev.summary}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                            <Clock className="w-3 h-3" />
                            {formatEventTime(ev.start, ev.isAllDay)}
                          </span>
                          {ev.location && (
                            <span className="inline-flex items-center gap-1">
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
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 shrink-0"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Always-visible Google Calendar Snapshot */}
        <aside className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                <Calendar className="w-4 h-4 text-emerald-500" />
                Google Calendar
              </div>
              {calendarConnected ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                  Synced
                </span>
              ) : (
                <button
                  onClick={() => onNavigateTab("settings")}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Connect
                </button>
              )}
            </div>

            {calendarConnected ? (
              calendarEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No upcoming events in the next 7 days.</p>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {calendarEvents.slice(0, 8).map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {ev.summary}
                      </div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {formatEventTime(ev.start, ev.isAllDay)}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="text-xs text-slate-500 space-y-2">
                <p>Link Google Calendar to view events and let Gemini add schedule blocks directly.</p>
                <button
                  onClick={() => onNavigateTab("settings")}
                  className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold transition"
                >
                  Setup Google Calendar
                </button>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-600/10 to-indigo-600/10 border border-blue-500/20 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400">
              <Sparkles className="w-4 h-4" />
              Ask Your Assistant
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Try saying: &quot;What do I have today and tomorrow?&quot;, &quot;Schedule a Google Calendar event tomorrow at 3pm&quot;, or &quot;What tasks did I give to Dani?&quot;
            </p>
            <button
              onClick={() => onNavigateTab("chat")}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open AI Assistant →
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
