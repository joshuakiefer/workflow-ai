// ============================================================
// WorkFlow AI — Preload Script
// Exposes a typed `workflowAI` API to the renderer via
// contextBridge.  This is the ONLY bridge between the main
// process and the renderer — nodeIntegration is disabled.
// ============================================================

import { contextBridge, ipcRenderer } from 'electron';
import {
  IPC_CHANNELS,
  type AppCategory,
  type AnalysisResult,
  type CaptureMetadata,
  type ChatMessage,
  type MonitoringStatus,
  type SessionData,
  type Suggestion,
  type UserSettings,
} from '../shared/types';

// ---- Helper wrappers -----------------------------------------

type IpcListener<T> = (data: T) => void;

/** Wraps ipcRenderer.on and returns a cleanup function */
function on<T>(
  channel: string,
  listener: IpcListener<T>,
): () => void {
  const handler = (_event: Electron.IpcRendererEvent, data: T) =>
    listener(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

// ---- Exposed API Definition ----------------------------------

const workflowAPI = {
  // ----------------------------------------------------------
  // Monitoring controls
  // ----------------------------------------------------------
  monitoring: {
    /** Start the screen capture / analysis loop */
    start: (): Promise<{ success: boolean; status?: MonitoringStatus; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITORING_START),

    /** Pause the capture loop (keeps history) */
    pause: (): Promise<{ success: boolean; status?: MonitoringStatus; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITORING_PAUSE),

    /** Stop the capture loop and clear in-memory buffer */
    stop: (): Promise<{ success: boolean; status?: MonitoringStatus; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITORING_STOP),

    /** Get the current monitoring status */
    getStatus: (): Promise<{ status: MonitoringStatus }> =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITORING_STATUS),

    /** Subscribe to status change events from the main process */
    onStatusChanged: (listener: IpcListener<MonitoringStatus>): (() => void) =>
      on<MonitoringStatus>(IPC_CHANNELS.MONITORING_STATUS_CHANGED, listener),
  },

  // ----------------------------------------------------------
  // Capture events
  // ----------------------------------------------------------
  capture: {
    /** Subscribe to new capture metadata events */
    onNew: (listener: IpcListener<CaptureMetadata>): (() => void) =>
      on<CaptureMetadata>(IPC_CHANNELS.CAPTURE_NEW, listener),

    /** Subscribe to analysis results from Claude */
    onAnalysisResult: (listener: IpcListener<AnalysisResult>): (() => void) =>
      on<AnalysisResult>(IPC_CHANNELS.CAPTURE_ANALYSIS_RESULT, listener),

    /** Subscribe to capture/analysis errors */
    onError: (listener: IpcListener<string>): (() => void) =>
      on<string>(IPC_CHANNELS.CAPTURE_ERROR, listener),
  },

  // ----------------------------------------------------------
  // Suggestions
  // ----------------------------------------------------------
  suggestions: {
    /** Subscribe to new suggestion events pushed from main */
    onNew: (listener: IpcListener<Suggestion>): (() => void) =>
      on<Suggestion>(IPC_CHANNELS.SUGGESTION_NEW, listener),

    /** Submit feedback for a suggestion */
    feedback: (
      id: string,
      feedback: 'helpful' | 'not-helpful',
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTION_FEEDBACK, id, feedback),

    /** Dismiss a suggestion so it no longer appears */
    dismiss: (id: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTION_DISMISS, id),

    /** Fetch the most recent non-dismissed suggestions */
    getRecent: (limit?: number): Promise<Suggestion[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.SUGGESTION_GET_RECENT, limit),
  },

  // ----------------------------------------------------------
  // Chat
  // ----------------------------------------------------------
  chat: {
    /**
     * Send a user chat message.
     * The streaming response arrives via onStreamChunk / onStreamEnd.
     */
    send: (
      message: string,
    ): Promise<{ success: boolean; messageId?: string; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_SEND, message),

    /** Subscribe to incoming stream chunks from the assistant */
    onStreamChunk: (listener: IpcListener<string>): (() => void) =>
      on<string>(IPC_CHANNELS.CHAT_STREAM_CHUNK, listener),

    /** Subscribe to stream completion (no data payload) */
    onStreamEnd: (listener: () => void): (() => void) => {
      const handler = () => listener();
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM_END, handler);
      return () =>
        ipcRenderer.removeListener(IPC_CHANNELS.CHAT_STREAM_END, handler);
    },

    /** Subscribe to streamed chat response (combines chunks) */
    onResponse: (listener: IpcListener<string>): (() => void) =>
      on<string>(IPC_CHANNELS.CHAT_RESPONSE, listener),

    /** Fetch previous chat history */
    getHistory: (limit?: number): Promise<ChatMessage[]> =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_HISTORY, limit),
  },

  // ----------------------------------------------------------
  // Settings
  // ----------------------------------------------------------
  settings: {
    /** Get the full current settings object */
    get: (): Promise<UserSettings | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),

    /** Update one or more settings values */
    update: (
      partial: Partial<UserSettings>,
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),

    /** Persist the Anthropic API key to electron-store */
    setApiKey: (
      key: string,
    ): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_API_KEY_SET, key),

    /** Test an API key without saving it */
    testApiKey: (
      key: string,
    ): Promise<{ success: boolean; valid: boolean; error?: string }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_API_KEY_TEST, key),
  },

  // ----------------------------------------------------------
  // Session data
  // ----------------------------------------------------------
  session: {
    /** Get the currently active session */
    getCurrent: (): Promise<SessionData | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_CURRENT),

    /** Get a session summary including live API usage stats */
    getSummary: (): Promise<SessionData | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.SESSION_SUMMARY),
  },

  // ----------------------------------------------------------
  // App detection
  // ----------------------------------------------------------
  app: {
    /** Subscribe to active app change events */
    onDetected: (
      listener: IpcListener<{
        name: string;
        category: AppCategory;
        windowTitle: string;
      }>,
    ): (() => void) =>
      on<{ name: string; category: AppCategory; windowTitle: string }>(
        IPC_CHANNELS.APP_DETECTED,
        listener,
      ),
  },

  // ----------------------------------------------------------
  // Window controls
  // ----------------------------------------------------------
  window: {
    /** Minimise the overlay window */
    minimize: (): void => ipcRenderer.send(IPC_CHANNELS.WINDOW_MINIMIZE),

    /** Toggle the overlay window visibility */
    toggleOverlay: (): void =>
      ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_OVERLAY),
  },

  // ----------------------------------------------------------
  // Navigation (emitted from tray menu to renderer)
  // ----------------------------------------------------------
  navigation: {
    /** Subscribe to navigate events (e.g. 'navigate', '/chat') */
    onNavigate: (listener: IpcListener<string>): (() => void) =>
      on<string>('navigate', listener),
  },
} as const;

// ---- Expose via contextBridge --------------------------------

contextBridge.exposeInMainWorld('workflowAI', workflowAPI);

// ---- Type Export for Renderer --------------------------------
// This type is re-exported so the renderer can import it
// via a declare statement in its env.d.ts:
//   declare const workflowAI: import('../preload/preload').WorkflowAIApi;

export type WorkflowAIApi = typeof workflowAPI;
