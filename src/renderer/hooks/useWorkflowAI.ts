// ============================================================
// WorkFlow AI — useWorkflowAI Custom Hook
// Wraps window.workflowAI IPC calls with React state management.
// Sets up event listeners on mount, cleans up on unmount.
// Handles streaming chat responses.
// ============================================================

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  MonitoringStatus,
  Suggestion,
  ChatMessage,
  SessionData,
  UserSettings,
  AppCategory,
} from '../../shared/types';

export interface ActiveApp {
  name: string;
  category: AppCategory;
  windowTitle: string;
}

export interface UseWorkflowAIReturn {
  // State
  monitoringStatus: MonitoringStatus;
  suggestions: Suggestion[];
  chatMessages: ChatMessage[];
  session: SessionData | null;
  settings: UserSettings | null;
  activeApp: ActiveApp | null;
  isStreamingChat: boolean;
  streamingContent: string;
  lastCaptureTime: string | null;
  isLoading: boolean;
  error: string | null;

  // Monitoring methods
  startMonitoring: () => Promise<void>;
  pauseMonitoring: () => Promise<void>;
  stopMonitoring: () => Promise<void>;

  // Suggestion methods
  provideFeedback: (id: string, feedback: 'helpful' | 'not-helpful') => Promise<void>;
  dismissSuggestion: (id: string) => Promise<void>;

  // Chat methods
  sendChat: (message: string) => Promise<void>;
  clearError: () => void;

  // Settings methods
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  setApiKey: (key: string) => Promise<{ success: boolean; error?: string }>;
  testApiKey: (key: string) => Promise<{ success: boolean; valid: boolean; error?: string }>;

  // Session methods
  refreshSession: () => Promise<void>;
}

export function useWorkflowAI(): UseWorkflowAIReturn {
  const [monitoringStatus, setMonitoringStatus] = useState<MonitoringStatus>('off');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [session, setSession] = useState<SessionData | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [activeApp, setActiveApp] = useState<ActiveApp | null>(null);
  const [isStreamingChat, setIsStreamingChat] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [lastCaptureTime, setLastCaptureTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ref to accumulate streaming chunks without causing re-renders for each char
  const streamBufferRef = useRef('');
  const streamingMsgIdRef = useRef<string | null>(null);

  // ---- Initial data load ----------------------------------------
  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!window.workflowAI) return;

      try {
        setIsLoading(true);

        const [statusRes, recentSuggestions, history, currentSettings, currentSession] =
          await Promise.allSettled([
            window.workflowAI.monitoring.getStatus(),
            window.workflowAI.suggestions.getRecent(50),
            window.workflowAI.chat.getHistory(50),
            window.workflowAI.settings.get(),
            window.workflowAI.session.getCurrent(),
          ]);

        if (cancelled) return;

        if (statusRes.status === 'fulfilled') {
          setMonitoringStatus(statusRes.value.status);
        }
        if (recentSuggestions.status === 'fulfilled') {
          setSuggestions(recentSuggestions.value.filter((s) => !s.dismissed));
        }
        if (history.status === 'fulfilled') {
          setChatMessages(history.value);
        }
        if (currentSettings.status === 'fulfilled' && currentSettings.value) {
          setSettings(currentSettings.value);
        }
        if (currentSession.status === 'fulfilled') {
          setSession(currentSession.value);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to initialize');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- Event listeners ------------------------------------------
  useEffect(() => {
    if (!window.workflowAI) return;

    const cleanups: Array<() => void> = [];

    // Monitoring status changes
    cleanups.push(
      window.workflowAI.monitoring.onStatusChanged((status) => {
        setMonitoringStatus(status);
      }),
    );

    // New suggestions
    cleanups.push(
      window.workflowAI.suggestions.onNew((suggestion) => {
        setSuggestions((prev) => {
          // Avoid duplicates
          if (prev.find((s) => s.id === suggestion.id)) return prev;
          return [suggestion, ...prev];
        });
      }),
    );

    // Capture events — update last capture time
    cleanups.push(
      window.workflowAI.capture.onNew((metadata) => {
        setLastCaptureTime(metadata.timestamp);
        if (metadata.activeApp) {
          setActiveApp({
            name: metadata.activeApp,
            category: metadata.appCategory,
            windowTitle: metadata.windowTitle,
          });
        }
      }),
    );

    // Capture errors
    cleanups.push(
      window.workflowAI.capture.onError((errMsg) => {
        setError(errMsg);
      }),
    );

    // App detection
    cleanups.push(
      window.workflowAI.app.onDetected((appInfo) => {
        setActiveApp(appInfo);
      }),
    );

    // Chat streaming — accumulate chunks
    cleanups.push(
      window.workflowAI.chat.onStreamChunk((chunk) => {
        streamBufferRef.current += chunk;
        setStreamingContent(streamBufferRef.current);
        setIsStreamingChat(true);
      }),
    );

    // Chat stream end — finalise the message
    cleanups.push(
      window.workflowAI.chat.onStreamEnd(() => {
        const finalContent = streamBufferRef.current;
        const msgId = streamingMsgIdRef.current;

        if (finalContent) {
          const newMessage: ChatMessage = {
            id: msgId ?? `assistant-${Date.now()}`,
            role: 'assistant',
            content: finalContent,
            timestamp: new Date().toISOString(),
            hadScreenContext: true,
          };
          setChatMessages((prev) => {
            // If we were building a streaming placeholder, replace it; otherwise append
            const idx = prev.findIndex((m) => m.id === msgId);
            if (idx !== -1) {
              const updated = [...prev];
              updated[idx] = newMessage;
              return updated;
            }
            return [...prev, newMessage];
          });
        }

        streamBufferRef.current = '';
        streamingMsgIdRef.current = null;
        setStreamingContent('');
        setIsStreamingChat(false);
      }),
    );

    // Non-streaming chat response (fallback)
    cleanups.push(
      window.workflowAI.chat.onResponse((content) => {
        const newMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content,
          timestamp: new Date().toISOString(),
          hadScreenContext: true,
        };
        setChatMessages((prev) => [...prev, newMessage]);
        setIsStreamingChat(false);
      }),
    );

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, []);

  // ---- Session polling (every 30s) ------------------------------
  useEffect(() => {
    const interval = setInterval(async () => {
      if (!window.workflowAI) return;
      try {
        const s = await window.workflowAI.session.getSummary();
        setSession(s);
      } catch {
        // silently ignore session refresh errors
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, []);

  // ---- Methods --------------------------------------------------
  const startMonitoring = useCallback(async () => {
    if (!window.workflowAI) return;
    setError(null);
    const res = await window.workflowAI.monitoring.start();
    if (!res.success) setError(res.error ?? 'Failed to start monitoring');
    else if (res.status) setMonitoringStatus(res.status);
  }, []);

  const pauseMonitoring = useCallback(async () => {
    if (!window.workflowAI) return;
    const res = await window.workflowAI.monitoring.pause();
    if (!res.success) setError(res.error ?? 'Failed to pause monitoring');
    else if (res.status) setMonitoringStatus(res.status);
  }, []);

  const stopMonitoring = useCallback(async () => {
    if (!window.workflowAI) return;
    const res = await window.workflowAI.monitoring.stop();
    if (!res.success) setError(res.error ?? 'Failed to stop monitoring');
    else if (res.status) setMonitoringStatus(res.status);
  }, []);

  const provideFeedback = useCallback(
    async (id: string, feedback: 'helpful' | 'not-helpful') => {
      if (!window.workflowAI) return;
      const res = await window.workflowAI.suggestions.feedback(id, feedback);
      if (res.success) {
        setSuggestions((prev) =>
          prev.map((s) => (s.id === id ? { ...s, feedback } : s)),
        );
      }
    },
    [],
  );

  const dismissSuggestion = useCallback(async (id: string) => {
    if (!window.workflowAI) return;
    const res = await window.workflowAI.suggestions.dismiss(id);
    if (res.success) {
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
    }
  }, []);

  const sendChat = useCallback(async (message: string) => {
    if (!window.workflowAI) return;
    setError(null);

    // Add user message immediately
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: new Date().toISOString(),
      hadScreenContext: false,
    };
    setChatMessages((prev) => [...prev, userMessage]);

    // Add streaming placeholder
    const placeholderId = `assistant-stream-${Date.now()}`;
    streamingMsgIdRef.current = placeholderId;
    streamBufferRef.current = '';
    setStreamingContent('');
    setIsStreamingChat(true);

    const res = await window.workflowAI.chat.send(message);
    if (!res.success) {
      setError(res.error ?? 'Failed to send message');
      setIsStreamingChat(false);
      streamingMsgIdRef.current = null;
    } else if (res.messageId) {
      streamingMsgIdRef.current = res.messageId;
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const updateSettings = useCallback(async (partial: Partial<UserSettings>) => {
    if (!window.workflowAI) return;
    const res = await window.workflowAI.settings.update(partial);
    if (res.success) {
      setSettings((prev) => (prev ? { ...prev, ...partial } : prev));
    } else {
      setError(res.error ?? 'Failed to update settings');
    }
  }, []);

  const setApiKey = useCallback(async (key: string) => {
    if (!window.workflowAI) return { success: false, error: 'API not available' };
    const res = await window.workflowAI.settings.setApiKey(key);
    if (res.success) {
      setSettings((prev) => (prev ? { ...prev, apiKeyConfigured: true } : prev));
    }
    return res;
  }, []);

  const testApiKey = useCallback(async (key: string) => {
    if (!window.workflowAI) return { success: false, valid: false, error: 'API not available' };
    return window.workflowAI.settings.testApiKey(key);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!window.workflowAI) return;
    const s = await window.workflowAI.session.getSummary();
    setSession(s);
  }, []);

  return {
    monitoringStatus,
    suggestions,
    chatMessages,
    session,
    settings,
    activeApp,
    isStreamingChat,
    streamingContent,
    lastCaptureTime,
    isLoading,
    error,
    startMonitoring,
    pauseMonitoring,
    stopMonitoring,
    provideFeedback,
    dismissSuggestion,
    sendChat,
    clearError,
    updateSettings,
    setApiKey,
    testApiKey,
    refreshSession,
  };
}
