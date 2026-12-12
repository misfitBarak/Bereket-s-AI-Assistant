"use client";

import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  Calendar,
  Sparkles,
  Plus,
  Sun,
  Moon,
  Settings,
} from "lucide-react";
import { TaskAppView } from "@/components/tasks/TaskAppView";
import { ChatView } from "@/components/chat/ChatView";
import { SettingsView } from "@/components/settings/SettingsView";
import { TaskModal } from "@/components/tasks/TaskModal";
import { TaskItem, WorkspaceType } from "@/types";

type AppTab = "today" | "upcoming" | "chat" | "settings";

export default function Home() {
  const [activeTab, setActiveTab] = useState<AppTab>("today");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  // Task Modal state (used when clicking an existing task to edit)
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskModalInitial, setTaskModalInitial] = useState<Partial<TaskItem> | null>(null);
  const [taskModalDefaultWorkspace, setTaskModalDefaultWorkspace] =
    useState<WorkspaceType>("personal_projects");
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Initialize theme
  useEffect(() => {
    const savedTheme = localStorage.getItem("abbay_theme") as "dark" | "light" | null;
    const initialTheme = savedTheme || "dark";
    setTheme(initialTheme);
    if (initialTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  // Read ?tab= from URL (e.g., after Google Calendar OAuth callback)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (tabParam === "schedule" || tabParam === "today") setActiveTab("today");
    else if (tabParam === "upcoming") setActiveTab("upcoming");
    else if (tabParam === "chat") setActiveTab("chat");
    else if (tabParam === "settings") setActiveTab("settings");
  }, []);

  const handleToggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark";
    setTheme(newTheme);
    localStorage.setItem("abbay_theme", newTheme);
    if (newTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  const handleOpenTaskModal = (task?: Partial<TaskItem>, workspace?: WorkspaceType) => {
    setTaskModalInitial(task || null);
    setTaskModalDefaultWorkspace(workspace || "personal_projects");
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = async (taskData: Partial<TaskItem>) => {
    const isEdit = Boolean(taskData.id);
    const res = await fetch("/api/tasks", {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(taskData),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || "Failed to save task");
    }
    setRefreshTrigger((prev) => prev + 1);
  };

  const primaryTabs = [
    { id: "today" as AppTab, label: "Today", icon: CheckCircle2 },
    { id: "upcoming" as AppTab, label: "Upcoming", icon: Calendar },
    { id: "chat" as AppTab, label: "Assistant", icon: Sparkles },
  ];

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden bg-slate-100 dark:bg-[#0B0D14] text-slate-900 dark:text-slate-100">
      {/* Ambient Obsidian Depth Glows (illuminates liquid-glass cards) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 hidden dark:block">
        <div className="absolute -top-28 -left-24 w-96 h-96 rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="absolute top-1/3 -right-28 w-[28rem] h-[28rem] rounded-full bg-violet-600/18 blur-[130px]" />
        <div className="absolute -bottom-32 left-1/4 w-96 h-96 rounded-full bg-fuchsia-600/12 blur-[130px]" />
      </div>

      {/* Slim Liquid-Glass Top Navigation Bar */}
      <header className="relative z-20 h-14 px-4 sm:px-6 liquid-glass-soft border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between shrink-0">
        {/* Minimal Brand */}
        <button
          onClick={() => setActiveTab("today")}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-8 h-8 rounded-xl liquid-glow-pill text-white flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
            GSD
          </span>
        </button>

        {/* Desktop Centered Curved Liquid-Glass Pill Tabs (Today, Upcoming, Assistant) */}
        <nav className="hidden md:flex items-center gap-1.5 p-1.5 rounded-full bg-slate-200/60 dark:bg-white/[0.04] border border-transparent dark:border-white/[0.08]">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  active
                    ? "liquid-glow-pill text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right Utility Icons (Theme + Settings only) */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleToggleTheme}
            title={theme === "dark" ? "Light Mode" : "Dark Mode"}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-500" />
            )}
          </button>

          <button
            onClick={() => setActiveTab(activeTab === "settings" ? "today" : "settings")}
            title="Settings & Google Calendar"
            className={`p-2 rounded-xl transition ${
              activeTab === "settings"
                ? "bg-slate-200 dark:bg-slate-800 text-blue-600 dark:text-blue-400"
                : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 overflow-hidden flex flex-col">
        {(activeTab === "today" || activeTab === "upcoming") && (
          <TaskAppView
            key={`${activeTab}-${refreshTrigger}`}
            mode={activeTab}
            onOpenTaskModal={handleOpenTaskModal}
            onOpenAssistant={() => setActiveTab("chat")}
            onOpenSettings={() => setActiveTab("settings")}
          />
        )}

        {activeTab === "chat" && (
          <ChatView
            onRefreshData={() => setRefreshTrigger((prev) => prev + 1)}
            onOpenSettings={() => setActiveTab("settings")}
          />
        )}

        {activeTab === "settings" && <SettingsView />}
      </main>

      {/* Centered Floating Plus Button ABOVE the Curved Dock */}
      <div className="relative z-20 md:hidden shrink-0 px-4 pb-3 pt-1 pointer-events-none flex flex-col items-center gap-2.5">
        <button
          onClick={() => handleOpenTaskModal()}
          aria-label="Add Task"
          className="pointer-events-auto w-12 h-12 rounded-full liquid-glow-pill text-white flex items-center justify-center hover:scale-105 active:scale-95 transition"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* Curved Liquid-Glass Mobile Dock (Today, Upcoming, Assistant) */}
        <nav className="pointer-events-auto w-full h-16 rounded-[30px] liquid-glass grid grid-cols-3 items-center px-3">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-full text-[11px] font-medium transition ${
                  active ? "text-indigo-500 dark:text-indigo-300 font-semibold" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <span className={`p-1.5 rounded-full transition ${active ? "bg-indigo-500/20" : ""}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Task Edit Modal (opens when tapping an existing task) */}
      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSave={handleSaveTask}
        initialTask={taskModalInitial}
        defaultWorkspace={taskModalDefaultWorkspace}
      />
    </div>
  );
}
