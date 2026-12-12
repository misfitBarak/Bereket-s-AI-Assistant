"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Users, Brain, Plus, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { TeamMemberItem, TaskItem, MemoryItem } from "@/types";

export const TeamMemoryView: React.FC = () => {
  const [team, setTeam] = useState<TeamMemberItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [memTitle, setMemTitle] = useState("");
  const [memContent, setMemContent] = useState("");
  const [savingMem, setSavingMem] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [teamRes, tasksRes, memRes] = await Promise.all([
        fetch("/api/team"),
        fetch("/api/tasks"),
        fetch("/api/memories"),
      ]);
      const teamData = await teamRes.json();
      const tasksData = await tasksRes.json();
      const memData = await memRes.json();

      if (teamData.success) setTeam(teamData.members || teamData.team || []);
      if (tasksData.success) {
        setTasks(
          (tasksData.tasks || []).filter(
            (t: TaskItem) => t.workspace !== "client_work" && t.status !== "completed"
          )
        );
      }
      if (memData.success) setMemories(memData.memories || []);
    } catch (err) {
      console.error("Failed to load team & memory:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    setSavingMem(true);
    try {
      const res = await fetch("/api/memories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: memTitle.trim(),
          content: memContent.trim(),
          category: "general_notes",
          importance: 4,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMemTitle("");
        setMemContent("");
        await loadData();
      }
    } finally {
      setSavingMem(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 pb-24 md:pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Team Delegation & Personal Memory
          </h3>
          <p className="text-xs text-slate-500">
            Track who you assigned tasks to and what your assistant remembers.
          </p>
        </div>
        <button
          onClick={loadData}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Team Delegation Roster */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Users className="w-4 h-4 text-blue-500" />
            Team Roster & Delegated Tasks
          </div>

          {team.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 text-center">
              No team members found.
            </div>
          ) : (
            <div className="space-y-3">
              {team.map((member) => {
                const delegated = tasks.filter(
                  (t) => t.assignedTo?.toLowerCase() === member.name.toLowerCase()
                );
                return (
                  <div
                    key={member.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">
                          {member.name}
                        </div>
                        <div className="text-xs text-slate-500">{member.role}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-semibold">
                        {delegated.length} active
                      </span>
                    </div>

                    {delegated.length > 0 ? (
                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {delegated.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{t.title}</span>
                            </span>
                            {t.dueDate && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0 ml-2">
                                <Clock className="w-3 h-3" />
                                {new Date(t.dueDate).toISOString().split("T")[0]}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 pt-1">No active delegated tasks.</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Assistant Memory */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Brain className="w-4 h-4 text-pink-500" />
            Assistant Memory ({memories.length})
          </div>

          <form
            onSubmit={handleAddMemory}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <input
              type="text"
              placeholder="Memory title (e.g. Abbay TV Morning Meeting)"
              value={memTitle}
              onChange={(e) => setMemTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <textarea
              rows={2}
              placeholder="What should the assistant remember?"
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
            <button
              type="submit"
              disabled={savingMem || !memTitle.trim() || !memContent.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Save Memory
            </button>
          </form>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {memories.map((m) => (
              <div
                key={m.id}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-xs text-slate-900 dark:text-white">
                    {m.title}
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {m.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {m.content}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
