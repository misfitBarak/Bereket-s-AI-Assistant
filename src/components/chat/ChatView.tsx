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
  Volume2,
  VolumeX,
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
  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedTts = localStorage.getItem("gsd_tts_enabled");
    if (savedTts === "true") setAutoSpeak(true);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stripMarkdownForSpeech = (text: string) =>
    text
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[*_`#>~]/g, "")
      .replace(/\[(.*?)\]\(.*?\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim();

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  };

  const speakText = (text: string, msgId: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingMsgId === msgId) {
      stopSpeaking();
      return;
    }
    window.speechSynthesis.cancel();
    const clean = stripMarkdownForSpeech(text);
    if (!clean) return;
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const toggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    localStorage.setItem("gsd_tts_enabled", String(next));
    if (!next) stopSpeaking();
  };

  // Suggested prompt chips
  const promptSuggestions = [
    "What do I have today and tomorrow?",
    "Show me my Google Calendar events.",
    "Add a recurring daily task to review priorities.",
    "What tasks did I assign to my team?",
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
        if (autoSpeak && data.message.content) {
          speakText(data.message.content, data.message.id);
        }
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
      <div className="px-4 sm:px-6 py-3 liquid-glass-soft border-b border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between shrink-0">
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
              Tasks, schedule, Google Calendar & team memory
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
            onClick={toggleAutoSpeak}
            title={autoSpeak ? "Auto-read replies: ON" : "Auto-read replies: OFF"}
            className={`text-xs px-2.5 py-1.5 rounded-lg border transition flex items-center gap-1.5 ${
              autoSpeak
                ? "border-indigo-500/50 bg-indigo-500/15 text-indigo-400"
                : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{autoSpeak ? "Voice On" : "Voice"}</span>
          </button>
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
            <div className="absolute right-0 top-11 w-72 max-h-80 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 z-30">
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
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6">
        {messages.length === 0 && !isLoading && (
          <div className="max-w-md mx-auto my-12 p-8 text-center liquid-glass rounded-3xl">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Hi Bereket — how can I help?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Ask me to plan today or tomorrow, add recurring tasks, check who is handling delegated work, or add events to your Google Calendar.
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
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm ${
                  isUser
                    ? "bg-slate-800 dark:bg-slate-700"
                    : "bg-gradient-to-tr from-blue-600 to-indigo-600"
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              {/* Message Content Bubble */}
              <div
                className={`flex-1 rounded-2xl px-5 py-4 text-sm leading-relaxed shadow-sm ${
                  isUser
                    ? "bg-blue-600 text-white max-w-xl ml-auto"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 max-w-3xl"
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

                {/* Read Aloud (Text-to-Speech) button for assistant replies */}
                {!isUser && msg.content && (
                  <div className="mt-2.5 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => speakText(msg.content, msg.id)}
                      className={`text-[11px] px-2 py-1 rounded-lg inline-flex items-center gap-1 transition ${
                        speakingMsgId === msg.id
                          ? "bg-indigo-500/20 text-indigo-400 font-semibold"
                          : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]"
                      }`}
                    >
                      {speakingMsgId === msg.id ? (
                        <>
                          <VolumeX className="w-3 h-3" /> Stop
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3" /> Listen
                        </>
                      )}
                    </button>
                  </div>
                )}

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
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shrink-0 shadow-sm animate-pulse">
              <Bot className="w-4 h-4" />
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-4 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
              <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
              <span>Checking your tasks and calendar...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompt Suggestion Chips */}
      <div className="px-4 md:px-8 py-2 bg-slate-100/70 dark:bg-slate-900/40 border-t border-slate-200 dark:border-slate-800/60 overflow-x-auto whitespace-nowrap scrollbar-none flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1 pl-1">
          <HelpCircle className="w-3.5 h-3.5" /> Suggested:
        </span>
        {promptSuggestions.map((prompt, i) => (
          <button
            key={i}
            onClick={() => handleSendMessage(prompt)}
            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition shadow-2xs shrink-0"
          >
            <span>{prompt}</span>
            <ArrowRight className="w-3 h-3 opacity-60" />
          </button>
        ))}
      </div>

      {/* Input Form Bar */}
      <div className="p-4 md:p-5 liquid-glass-soft border-t border-slate-200/70 dark:border-white/[0.06] shrink-0">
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
            placeholder="Ask anything (e.g. 'What do I have tomorrow?', 'Add Dentist to calendar Friday at 2pm')"
            className="w-full pl-5 pr-14 py-3.5 rounded-2xl border border-slate-300/80 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/60"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="absolute right-2 p-2.5 rounded-xl liquid-glow-pill text-white disabled:opacity-40 transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
