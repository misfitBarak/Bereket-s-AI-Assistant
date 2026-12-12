"use client";

import React, { useState, useEffect } from "react";
import { X, Calendar, Repeat, Plus, Check, Trash2, AlertCircle } from "lucide-react";
import { TaskItem, WorkspaceType, TaskPriority } from "@/types";

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export function parseSubtasks(description?: string | null): SubtaskItem[] {
  if (!description) return [];
  try {
    const parsed = JSON.parse(description);
    if (Array.isArray(parsed)) {
      return parsed.filter((s) => s && typeof s.title === "string");
    }
  } catch {
    // Legacy plain-text descriptions are ignored cleanly
  }
  return [];
}

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (taskData: Partial<TaskItem>) => Promise<void>;
  initialTask?: Partial<TaskItem> | null;
  defaultWorkspace?: WorkspaceType;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialTask,
  defaultWorkspace = "personal_projects",
}) => {
  const [title, setTitle] = useState("");
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [recurringSchedule, setRecurringSchedule] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialTask) {
      setTitle(initialTask.title || "");
      setSubtasks(parseSubtasks(initialTask.description));
      setDueDate(
        initialTask.dueDate ? new Date(initialTask.dueDate).toISOString().split("T")[0] : ""
      );
      setPriority(initialTask.priority || "medium");
      setRecurringSchedule(initialTask.recurringSchedule || "");
    } else {
      setTitle("");
      setSubtasks([]);
      setDueDate(new Date().toISOString().split("T")[0]);
      setPriority("medium");
      setRecurringSchedule("");
    }
    setNewSubtask("");
    setError("");
  }, [initialTask, isOpen]);

  if (!isOpen) return null;

  const handleAddSubtask = () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, title: trimmed, done: false },
    ]);
    setNewSubtask("");
  };

  const handleToggleSubtask = (id: string) => {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  };

  const handleDeleteSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please enter a task title");
      return;
    }

    // Include any typed-but-not-yet-added subtask automatically
    const finalSubtasks = newSubtask.trim()
      ? [
          ...subtasks,
          { id: `sub_${Date.now()}`, title: newSubtask.trim(), done: false },
        ]
      : subtasks;

    setIsSubmitting(true);
    setError("");
    try {
      await onSave({
        ...(initialTask?.id ? { id: initialTask.id } : {}),
        title: title.trim(),
        workspace: initialTask?.workspace || defaultWorkspace,
        description: finalSubtasks.length > 0 ? JSON.stringify(finalSubtasks) : null,
        priority,
        dueDate: dueDate ? new Date(dueDate + "T12:00:00").toISOString() : null,
        recurringSchedule: recurringSchedule.trim() || null,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save task");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-fade-in">
      <div className="liquid-glass rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-white/[0.1] pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-[#F5C56C] shadow-[0_0_10px_rgba(245,197,108,0.8)]" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {initialTask?.id ? "Edit Task" : "New Task"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-2xl bg-red-500/15 border border-red-400/30 flex items-center gap-2 text-xs text-red-500 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Task Title */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Task Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Edit promo video"
              className="w-full px-3.5 py-2.5 rounded-2xl liquid-glass-chip text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
            />
          </div>

          {/* Subtasks (right below Task Title) */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Subtasks ({subtasks.filter((s) => s.done).length}/{subtasks.length})
            </label>

            {subtasks.length > 0 && (
              <div className="space-y-1.5">
                {subtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl liquid-glass-chip"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSubtask(sub.id)}
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition ${
                        sub.done
                          ? "bg-indigo-500 border-indigo-500 text-white"
                          : "border-slate-400 dark:border-slate-500"
                      }`}
                    >
                      {sub.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>
                    <span
                      onClick={() => handleToggleSubtask(sub.id)}
                      className={`flex-1 text-xs cursor-pointer ${
                        sub.done
                          ? "line-through text-slate-400"
                          : "text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {sub.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSubtask(sub.id)}
                      className="text-slate-400 hover:text-rose-400 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Add a subtask (e.g. Syncing files, Rough cut)..."
                className="flex-1 px-3.5 py-2 rounded-xl liquid-glass-chip text-slate-900 dark:text-white text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="px-3 py-2 rounded-xl liquid-glass-chip text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:border-indigo-400/50 inline-flex items-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Due Date & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl liquid-glass-chip text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2.5 rounded-xl liquid-glass-chip text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
              >
                <option value="low" className="bg-slate-900 text-white">Low</option>
                <option value="medium" className="bg-slate-900 text-white">Medium</option>
                <option value="high" className="bg-slate-900 text-white">High</option>
                <option value="urgent" className="bg-slate-900 text-white">Urgent</option>
              </select>
            </div>
          </div>

          {/* Recurring Schedule */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" /> Recurring Schedule (Optional)
            </label>
            <select
              value={recurringSchedule}
              onChange={(e) => setRecurringSchedule(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl liquid-glass-chip text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
            >
              <option value="" className="bg-slate-900 text-white">One-time task (Not recurring)</option>
              <option value="Daily" className="bg-slate-900 text-white">Daily</option>
              <option value="Every Monday" className="bg-slate-900 text-white">Every Monday</option>
              <option value="Every Friday" className="bg-slate-900 text-white">Every Friday</option>
              <option value="Weekly" className="bg-slate-900 text-white">Weekly</option>
              <option value="Monthly" className="bg-slate-900 text-white">Monthly</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/60 dark:border-white/[0.1]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white/10 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl text-xs font-semibold liquid-glow-pill text-white transition disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : initialTask?.id ? "Update Task" : "Create Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
