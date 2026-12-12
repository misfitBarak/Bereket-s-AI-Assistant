"use client";

import React, { useState, useEffect } from "react";
import {
  Settings,
  Cpu,
  Key,
  ShieldCheck,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  Sparkles,
  Server,
  RefreshCw,
  Send,
  Lock,
  User,
  Phone,
  Trash2,
  Plus,
  MessageSquare,
  Terminal,
  Calendar,
} from "lucide-react";
import { AIProviderConfig } from "@/types";

export const SettingsView: React.FC = () => {
  const [config, setConfig] = useState<AIProviderConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Form inputs
  const [provider, setProvider] = useState<string>("auto");
  const [geminiKey, setGeminiKey] = useState("");
  const [openAIKey, setOpenAIKey] = useState("");
  const [anthropicKey, setAnthropicKey] = useState("");
  const [groqKey, setGroqKey] = useState("");
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState("http://localhost:11434");

  // Telegram inputs
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramAllowedUserId, setTelegramAllowedUserId] = useState("");
  const [telegramWebhookSecret, setTelegramWebhookSecret] = useState("");

  // Google Calendar inputs
  const [googleClientId, setGoogleClientId] = useState("");
  const [googleClientSecret, setGoogleClientSecret] = useState("");
  const [savingGoogle, setSavingGoogle] = useState(false);

  // Show/Hide key toggles
  const [showKeys, setShowKeys] = useState(false);

  // Personal Telegram state
  const [personalPhone, setPersonalPhone] = useState("");
  const [personalApiId, setPersonalApiId] = useState("");
  const [personalApiHash, setPersonalApiHash] = useState("");
  const [personalCode, setPersonalCode] = useState("");
  const [personalPassword, setPersonalPassword] = useState("");
  const [phoneCodeHash, setPhoneCodeHash] = useState("");
  const [personalAuthStep, setPersonalAuthStep] = useState<"phone" | "code" | "2fa">("phone");
  const [personalLoading, setPersonalLoading] = useState(false);
  const [personalMsg, setPersonalMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Contact Aliases
  const [contactAliases, setContactAliases] = useState<Record<string, string>>({});
  const [newAliasKey, setNewAliasKey] = useState("");
  const [newAliasValue, setNewAliasValue] = useState("");

  const fetchPersonalStatus = async () => {
    try {
      const res = await fetch("/api/telegram/personal");
      const data = await res.json();
      if (data.success && data.aliases) {
        setContactAliases(data.aliases);
      }
    } catch {}
  };

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.success && data.config) {
        setConfig(data.config);
        setProvider(data.config.provider);
        setOllamaBaseUrl(data.config.ollamaBaseUrl || "http://localhost:11434");
      }
    } catch (err) {
      console.error("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleStartPersonalLogin = async () => {
    if (!personalPhone.trim()) {
      setPersonalMsg({ text: "Please enter your phone number with country code.", type: "error" });
      return;
    }
    setPersonalLoading(true);
    setPersonalMsg(null);
    try {
      const res = await fetch("/api/telegram/personal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_login",
          phoneNumber: personalPhone.trim(),
          apiId: personalApiId.trim() || undefined,
          apiHash: personalApiHash.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success && data.phoneCodeHash) {
        setPhoneCodeHash(data.phoneCodeHash);
        setPersonalAuthStep("code");
        setPersonalMsg({ text: "Verification code sent to your Telegram app!", type: "success" });
      } else {
        setPersonalMsg({ text: data.error || "Failed to send verification code", type: "error" });
      }
    } catch (err: any) {
      setPersonalMsg({ text: err.message, type: "error" });
    } finally {
      setPersonalLoading(false);
    }
  };

  const handleCompletePersonalLogin = async () => {
    if (!personalCode.trim()) {
      setPersonalMsg({ text: "Please enter the verification code.", type: "error" });
      return;
    }
    setPersonalLoading(true);
    setPersonalMsg(null);
    try {
      const res = await fetch("/api/telegram/personal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_login",
          phoneNumber: personalPhone.trim(),
          phoneCodeHash,
          code: personalCode.trim(),
          password: personalPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPersonalMsg({ text: `Authenticated successfully as ${data.user?.firstName || "you"}!`, type: "success" });
        setPersonalAuthStep("phone");
        setPersonalCode("");
        setPersonalPassword("");
        fetchSettings();
        fetchPersonalStatus();
      } else if (data.requiresPassword) {
        setPersonalAuthStep("2fa");
        setPersonalMsg({ text: data.error || "Two-step verification (2FA) password required.", type: "error" });
      } else {
        setPersonalMsg({ text: data.error || "Login failed", type: "error" });
      }
    } catch (err: any) {
      setPersonalMsg({ text: err.message, type: "error" });
    } finally {
      setPersonalLoading(false);
    }
  };

  const handleDisconnectPersonal = async () => {
    if (!confirm("Are you sure you want to disconnect your personal Telegram account?")) return;
    setPersonalLoading(true);
    try {
      await fetch("/api/telegram/personal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect" }),
      });
      setPersonalMsg({ text: "Personal Telegram account disconnected.", type: "success" });
      fetchSettings();
    } catch (err: any) {
      setPersonalMsg({ text: err.message, type: "error" });
    } finally {
      setPersonalLoading(false);
    }
  };

  const handleAddAlias = async () => {
    if (!newAliasKey.trim() || !newAliasValue.trim()) return;
    try {
      const res = await fetch("/api/telegram/personal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_alias",
          alias: newAliasKey.trim(),
          contactName: newAliasValue.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setContactAliases((prev) => ({ ...prev, [newAliasKey.trim().toLowerCase()]: newAliasValue.trim() }));
        setNewAliasKey("");
        setNewAliasValue("");
      }
    } catch {}
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const payload: any = { provider, ollamaBaseUrl };
      if (geminiKey.trim()) payload.geminiKey = geminiKey.trim();
      if (openAIKey.trim()) payload.openAIKey = openAIKey.trim();
      if (anthropicKey.trim()) payload.anthropicKey = anthropicKey.trim();
      if (groqKey.trim()) payload.groqKey = groqKey.trim();
      if (telegramToken.trim()) payload.telegramToken = telegramToken.trim();
      if (telegramAllowedUserId.trim()) payload.telegramAllowedUserId = telegramAllowedUserId.trim();
      if (telegramWebhookSecret.trim()) payload.telegramWebhookSecret = telegramWebhookSecret.trim();

      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: "Settings updated successfully!", type: "success" });
        setGeminiKey("");
        setOpenAIKey("");
        setAnthropicKey("");
        setGroqKey("");
        setTelegramToken("");
        setTelegramAllowedUserId("");
        setTelegramWebhookSecret("");
        fetchSettings();
      } else {
        setMessage({ text: data.error || "Failed to save settings", type: "error" });
      }
    } catch (err: any) {
      setMessage({ text: err.message, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = () => {
    window.location.href = "/api/export";
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (!confirm("Restoring this backup will replace current data. Continue?")) return;

        const res = await fetch("/api/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restore", backupData: json }),
        });
        const data = await res.json();
        if (data.success) {
          alert("Backup successfully restored!");
          window.location.reload();
        } else {
          alert("Restore failed: " + data.error);
        }
      } catch (err: any) {
        alert("Invalid backup file: " + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleResetSeed = async () => {
    if (
      !confirm(
        "Reset and re-seed database with default Abbay TV Graphics Department, client projects, and memories?"
      )
    )
      return;

    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_seed" }),
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        window.location.reload();
      }
    } catch (err) {
      console.error("Failed to reset:", err);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center shadow-sm">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              System Settings & AI Configuration
            </h1>
            <p className="text-xs text-slate-500">
              Configure language models, external API providers, data backups, and security settings.
            </p>
          </div>
        </div>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
              : "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* AI Provider Status Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              AI Engine & Language Model Integration
            </h2>
          </div>

          {config?.isDemoMode ? (
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              Demo Mode Active (Autonomous Engine)
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              External AI Connected: {config?.activeProviderName}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          The assistant connects to external cloud providers (Google Gemini, OpenAI GPT-4o, Anthropic Claude, Groq) or runs locally in <strong>Intelligent Autonomous Engine mode</strong>. In Autonomous mode, it executes real tool calls, parses department workloads, and manages database state without requiring external API keys.
        </p>

        <form onSubmit={handleSaveSettings} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Active Provider Selection
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              >
                <option value="auto">Auto-Detect (Use any available key)</option>
                <option value="gemini">Google Gemini (Recommended - Fast & Function Calling)</option>
                <option value="openai">OpenAI (GPT-4o)</option>
                <option value="groq">Groq (Ultra-fast Llama 3.3)</option>
                <option value="anthropic">Anthropic Claude (Claude 3.5)</option>
                <option value="demo">Autonomous Local Engine (No Key Required)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Local Ollama Base URL
              </label>
              <input
                type="text"
                value={ollamaBaseUrl}
                onChange={(e) => setOllamaBaseUrl(e.target.value)}
                placeholder="http://localhost:11434"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Provider API Keys
            </span>
            <button
              type="button"
              onClick={() => setShowKeys(!showKeys)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              {showKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showKeys ? "Hide Key Fields" : "Show Key Fields"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Google Gemini API Key
                </label>
                {config?.hasGeminiKey && (
                  <span className="text-[10px] text-emerald-600 font-semibold">Configured</span>
                )}
              </div>
              <input
                type={showKeys ? "text" : "password"}
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={config?.hasGeminiKey ? "â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢" : "Paste AIzaSy..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  OpenAI API Key
                </label>
                {config?.hasOpenAIKey && (
                  <span className="text-[10px] text-emerald-600 font-semibold">Configured</span>
                )}
              </div>
              <input
                type={showKeys ? "text" : "password"}
                value={openAIKey}
                onChange={(e) => setOpenAIKey(e.target.value)}
                placeholder={config?.hasOpenAIKey ? "â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢" : "Paste sk-..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Groq API Key
                </label>
                {config?.hasGroqKey && (
                  <span className="text-[10px] text-emerald-600 font-semibold">Configured</span>
                )}
              </div>
              <input
                type={showKeys ? "text" : "password"}
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder={config?.hasGroqKey ? "â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢" : "Paste gsk_..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Anthropic API Key
                </label>
                {config?.hasAnthropicKey && (
                  <span className="text-[10px] text-emerald-600 font-semibold">Configured</span>
                )}
              </div>
              <input
                type={showKeys ? "text" : "password"}
                value={anthropicKey}
                onChange={(e) => setAnthropicKey(e.target.value)}
                placeholder={config?.hasAnthropicKey ? "â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢" : "Paste sk-ant-..."}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-end pt-3">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition shadow-sm"
            >
              {saving ? "Saving..." : "Save AI Settings"}
            </button>
          </div>
        </form>
      </div>

      {/* Telegram Bot Integration Card */}
      {/* Google Calendar Integration Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Google Calendar Integration
            </h2>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              config?.googleCalendar?.connected
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            {config?.googleCalendar?.connected
              ? `Connected (${config.googleCalendar.email || "Primary Calendar"})`
              : "Not Connected"}
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Connect your Google Calendar so your Personal Assistant can view your upcoming schedule and add events or reminders directly. Add your Google Cloud OAuth Client ID and Secret below, save, then click Connect Google Account.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Google OAuth Client ID
            </label>
            <input
              type="text"
              placeholder={config?.googleCalendar?.hasOAuthApp ? "Configured (enter new value to replace)" : "xxxx.apps.googleusercontent.com"}
              value={googleClientId}
              onChange={(e) => setGoogleClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Google OAuth Client Secret
            </label>
            <input
              type={showKeys ? "text" : "password"}
              placeholder={config?.googleCalendar?.hasOAuthApp ? "Configured (enter new value to replace)" : "GOCSPX-..."}
              value={googleClientSecret}
              onChange={(e) => setGoogleClientSecret(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={savingGoogle || (!googleClientId.trim() && !googleClientSecret.trim())}
            onClick={async () => {
              setSavingGoogle(true);
              try {
                const res = await fetch("/api/settings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ...(googleClientId.trim() ? { googleClientId: googleClientId.trim() } : {}),
                    ...(googleClientSecret.trim() ? { googleClientSecret: googleClientSecret.trim() } : {}),
                  }),
                });
                const data = await res.json();
                if (data.success) {
                  setGoogleClientId("");
                  setGoogleClientSecret("");
                  setMessage({ text: "Google OAuth credentials saved.", type: "success" });
                  fetchSettings();
                }
              } finally {
                setSavingGoogle(false);
              }
            }}
            className="px-4 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {savingGoogle ? "Saving..." : "Save OAuth Credentials"}
          </button>

          {config?.googleCalendar?.hasOAuthApp && !config?.googleCalendar?.connected && (
            <a
              href="/api/calendar/auth"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Connect Google Account
            </a>
          )}

          {config?.googleCalendar?.connected && (
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/calendar/events", { method: "DELETE" });
                setMessage({ text: "Google Calendar disconnected.", type: "success" });
                fetchSettings();
              }}
              className="px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              Disconnect Calendar
            </button>
          )}
        </div>
      </div>

      {/* Data Backup & Export / Restore Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Data Safety, Backups & Export
          </h2>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400">
          Export your complete database (tasks, projects, team members, memories, activity history) as a single JSON file. You can restore this file anytime or migrate to a production database.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={handleExportBackup}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition flex items-center gap-2"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            Download Complete JSON Backup
          </button>

          <label className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4 text-blue-600" />
            Restore From JSON File
            <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
          </label>

          <button
            onClick={handleResetSeed}
            className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold text-red-700 dark:text-red-400 transition flex items-center gap-2 ml-auto"
          >
            <RotateCcw className="w-4 h-4" />
            Re-seed Initial Department Data
          </button>
        </div>
      </div>
    </div>
  );
};
