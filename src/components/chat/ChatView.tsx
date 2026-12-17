"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Sparkles,
  Bot,
  User,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowRight,
  RefreshCw,
  SlidersHorizontal,
  SquarePen,
  History,
  Mic,
  MicOff,
} from "lucide-react";
import { ChatMessageItem, ActionConfirmation } from "@/types";

interface ChatViewProps {
  onRefreshData?: () => void;
  onOpenSettings?: () => void;
}

export const ChatView: React.FC<ChatViewProps> = ({ onRefreshData, onOpenSettings }) => {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [conversationId, setConversationId] = useState<string>(() => `chat_${Date.now()}`);
  const [conversations, setConversations] = useState<
    Array<{ conversationId: string; title: string; updatedAt: string }>
  >([]);
  const [showHistory, setShowHistory] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string>("Gemini");
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setSpeechSupported(
        typeof navigator !== "undefined" &&
          typeof navigator.mediaDevices?.getUserMedia === "function" &&
          typeof MediaRecorder !== "undefined"
      );
    }
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      try {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
    };
  }, []);

  const stopRecording = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    } catch {}
    setIsRecording(false);
  };

  const toggleRecording = async () => {
    if (isTranscribing) return;

    if (isRecording) {
      stopRecording();
      return;
    }

    if (
      typeof window === "undefined" ||
      typeof navigator.mediaDevices?.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setSpeechError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      setSpeechError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });

      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        try {
          mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        } catch {}
        mediaStreamRef.current = null;

        const recordedType = recorder.mimeType || mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunksRef.current, { type: recordedType });
        audioChunksRef.current = [];

        if (audioBlob.size < 100) return;

        setIsTranscribing(true);
        try {
          const ext = recordedType.includes("mp4")
            ? "mp4"
            : recordedType.includes("ogg")
            ? "ogg"
            : "webm";
          const formData = new FormData();
          formData.append("audio", audioBlob, `voice.${ext}`);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: formData,
          });
          const data = await res.json();

          if (!res.ok || !data.success) {
            setSpeechError(data.error || "Could not transcribe voice recording.");
          } else if (data.text) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text));
          }
        } catch (err: any) {
          setSpeechError(err?.message || "Failed to transcribe voice recording.");
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err: any) {
      try {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setSpeechError("Microphone access denied. Please allow mic permission in your browser.");
      } else if (err?.name === "NotFoundError") {
        setSpeechError("No microphone found on this device.");
      } else {
        setSpeechError(err?.message || "Could not start voice recording.");
      }
      setIsRecording(false);
    }
  };

  // Suggested prompt chips
  const promptSuggestions = [
    "What do I have today and tomorrow?",
    "Show me my Google Calendar events.",
    "Add a recurring daily task to review priorities.",
    "Create one task with 3 subtasks for tomorrow.",
    "Show me everything overdue.",
    "Schedule a Google Calendar event tomorrow at 10 AM.",
  ];

  const fetchMessages = async (targetConvId: string = conversationId) => {
    try {
      const res = await fetch(`/api/chat?conversationId=${encodeURIComponent(targetConvId)}`);
      const data = await res.json();
      if (data.success && data.messages) {
        setMessages(data.messages);
      }
    } catch (err) {
      console.error("Failed to fetch messages:", err);
    }
  };

  const fetchConversations = async () => {
    try {
      const res = await fetch("/api/chat?action=conversations");
      const data = await res.json();
      if (data.success && data.conversations) {
        setConversations(data.conversations);
      }
    } catch {}
  };

  const handleNewChat = () => {
    const freshId = `chat_${Date.now()}`;
    setConversationId(freshId);
    setMessages([]);
    setShowHistory(false);
  };

  const handleSelectConversation = async (targetId: string) => {
    setConversationId(targetId);
    setShowHistory(false);
    await fetchMessages(targetId);
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.success && data.config) {
        setActiveProvider(data.config.activeProviderName);
        setIsDemoMode(data.config.isDemoMode);
      }
    } catch (err) {
      console.error("Failed to fetch settings:", err);
    }
  };

  useEffect(() => {
    // Always start clean & new on mount; load past chat titles for the History menu
    fetchSettings();
    fetchConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || isLoading) return;

    if (isRecording) stopRecording();
    setInput("");

    // Optimistically add user message
    const tempUserMsg: ChatMessageItem = {
      id: `temp_${Date.now()}`,
      conversationId,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId }),
      });
      const data = await res.json();

      if (data.success && data.message) {
        setMessages((prev) => [...prev, data.message]);
        if (data.message.providerUsed) setActiveProvider(data.message.providerUsed);
        if (data.message.isDemoMode !== undefined) setIsDemoMode(data.message.isDemoMode);
        fetchConversations();
        onRefreshData?.();
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            conversationId,
            role: "assistant",
            content: `Error: ${data.error || "Failed to communicate with assistant"}`,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          conversationId,
          role: "assistant",
          content: `Network connection error: ${err.message}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmAction = async (
    confirmation: ActionConfirmation,
    messageId: string,
    approved: boolean
  ) => {
    try {
      const res = await fetch("/api/ai/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmationId: confirmation.id,
          messageId,
          approved,
          payload: confirmation.payload,
        }),
      });
      const data = await res.json();
      if (data.success) {
        // Refresh messages and data
        fetchMessages();
        onRefreshData?.();
      }
    } catch (err) {
      console.error("Action confirmation error:", err);
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      {/* Top Assistant Status Header */}
      <div className="relative z-30 px-4 sm:px-6 py-3 liquid-glass-soft border-b border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl liquid-glow-pill flex items-center justify-center text-white">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900 dark:text-white">
                AI Assistant
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                {isDemoMode ? "Local Mode" : "Gemini Ready"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tasks, subtasks, schedule & Google Calendar
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-2">
          {isDemoMode && onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">API Key</span>
            </button>
          )}
          <button
            onClick={() => setShowHistory((v) => !v)}
            title="Chat History"
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
          </button>
          <button
            onClick={handleNewChat}
            title="New Chat"
            className="text-xs px-3 py-1.5 rounded-xl liquid-glow-pill text-white font-semibold transition flex items-center gap-1.5"
          >
            <SquarePen className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>

          {showHistory && (
            <div className="absolute right-0 top-11 w-72 max-h-80 overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#111422]/90 backdrop-blur-2xl border border-slate-200/80 dark:border-white/20 shadow-2xl p-2 z-50">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Recent Chats
              </div>
              {conversations.length === 0 ? (
                <div className="px-2.5 py-3 text-xs text-slate-400">No saved chats yet.</div>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.conversationId}
                    onClick={() => handleSelectConversation(c.conversationId)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition truncate ${
                      c.conversationId === conversationId
                        ? "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-semibold"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {c.title}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="relative z-10 flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6">
        {messages.length === 0 && !isLoading && (
          <div className="max-w-md mx-auto my-12 p-8 text-center liquid-glass rounded-3xl">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Hi Bereket — how can I help?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Ask me to plan today or tomorrow, add recurring tasks, manage subtasks inside a task, or add events to your Google Calendar.
            </p>
          </div>
        )}
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={`flex gap-3 md:gap-4 max-w-4xl mx-auto ${
                isUser ? "flex-row-reverse" : "flex-row"
              }`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white ${
                  isUser
                    ? "liquid-glass-chip text-slate-700 dark:text-slate-200"
                    : "liquid-glow-pill"
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              {/* Message Content Bubble */}
              <div
                className={`flex-1 rounded-3xl px-5 py-4 text-sm leading-relaxed ${
                  isUser
                    ? "liquid-glow-pill text-white max-w-xl ml-auto"
                    : "liquid-glass text-slate-800 dark:text-slate-100 max-w-3xl"
                }`}
              >
                {/* Tool calls badges if present */}
                {Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {msg.toolCalls.map((tc: any, i: number) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900"
                      >
                        <Wrench className="w-3 h-3" />
                        Tool: {tc.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* Render Content */}
                <div className="whitespace-pre-wrap font-sans">{msg.content}</div>

                {/* Consequential Action Confirmation Card */}
                {msg.pendingConfirmation && (
                  <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200">
                    <div className="flex items-start gap-2.5 mb-2">
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-semibold text-sm">
                          {msg.pendingConfirmation.title}
                        </h4>
                        <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                          {msg.pendingConfirmation.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mt-3 pt-2 border-t border-amber-200 dark:border-amber-800/60">
                      <button
                        onClick={() =>
                          handleConfirmAction(msg.pendingConfirmation!, msg.id, true)
                        }
                        className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition flex items-center gap-1.5 shadow-sm"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm & Execute Action
                      </button>
                      <button
                        onClick={() =>
                          handleConfirmAction(msg.pendingConfirmation!, msg.id, false)
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex gap-4 max-w-4xl mx-auto">
            <div className="w-8 h-8 rounded-xl liquid-glow-pill flex items-center justify-center text-white shrink-0 animate-pulse">
              <Bot className="w-4 h-4" />
            </div>
            <div className="liquid-glass rounded-3xl px-5 py-4 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Checking your tasks and calendar...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompt Suggestion Chips */}
      <div className="px-4 md:px-8 py-2.5 liquid-glass-soft border-t border-slate-200/70 dark:border-white/[0.06] overflow-x-auto whitespace-nowrap scrollbar-none flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1 pl-1">
          <HelpCircle className="w-3.5 h-3.5" /> Suggested:
        </span>
        {promptSuggestions.map((prompt, i) => (
          <button
            key={i}
            onClick={() => handleSendMessage(prompt)}
            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full liquid-glass-chip text-slate-700 dark:text-slate-300 hover:border-indigo-400/50 hover:text-indigo-500 dark:hover:text-indigo-300 transition shrink-0"
          >
            <span>{prompt}</span>
            <ArrowRight className="w-3 h-3 opacity-60" />
          </button>
        ))}
      </div>

      {/* Input Form Bar */}
      <div className="p-4 md:p-5 liquid-glass-soft border-t border-slate-200/70 dark:border-white/[0.06] shrink-0">
        {speechError && (
          <div className="max-w-4xl mx-auto mb-2 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
            <span>{speechError}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleRecording}
                className="px-2 py-0.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-white font-semibold transition"
              >
                Allow Mic
              </button>
              <button
                type="button"
                onClick={() => setSpeechError(null)}
                className="text-rose-200 hover:text-white font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="max-w-4xl mx-auto relative flex items-center"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isRecording
                ? "Recording... tap mic to stop & transcribe"
                : isTranscribing
                ? "Transcribing your voice..."
                : "Ask anything (e.g. 'What do I have tomorrow?', 'Add Dentist to calendar Friday at 2pm')"
            }
            className="w-full pl-5 pr-24 py-3.5 rounded-2xl border border-slate-300/80 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
          />
          <div className="absolute right-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleRecording}
              disabled={isLoading || isTranscribing}
              title={
                !speechSupported
                  ? "Microphone recording unavailable"
                  : isTranscribing
                  ? "Transcribing audio..."
                  : isRecording
                  ? "Stop recording & transcribe"
                  : "Record voice to text"
              }
              className={`p-2.5 rounded-xl transition flex items-center justify-center ${
                isRecording
                  ? "bg-rose-500/20 text-rose-400 border border-rose-500/40 animate-pulse"
                  : isTranscribing
                  ? "bg-indigo-500/15 text-indigo-400 border border-indigo-400/30"
                  : "text-slate-500 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] border border-transparent"
              }`}
            >
              {isTranscribing ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : isRecording ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="p-2.5 rounded-xl liquid-glow-pill text-white disabled:opacity-40 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
