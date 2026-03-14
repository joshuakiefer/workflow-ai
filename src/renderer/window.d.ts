// ============================================================
// WorkFlow AI — Window Type Declaration
// Extends the global Window interface with the workflowAI API
// that is injected by the preload script via contextBridge.
// ============================================================

import type {
  AppCategory,
  AnalysisResult,
  CaptureMetadata,
  ChatMessage,
  MonitoringStatus,
  SessionData,
  Suggestion,
  UserSettings,
} from '../shared/types';

type IpcListener<T> = (data: T) => void;

interface WorkflowAIMonitoring {
  start: () => Promise<{ success: boolean; status?: MonitoringStatus; error?: string }>;
  pause: () => Promise<{ success: boolean; status?: MonitoringStatus; error?: string }>;
  stop: () => Promise<{ success: boolean; status?: MonitoringStatus; error?: string }>;
  getStatus: () => Promise<{ status: MonitoringStatus }>;
  onStatusChanged: (listener: IpcListener<MonitoringStatus>) => () => void;
}

interface WorkflowAICapture {
  onNew: (listener: IpcListener<CaptureMetadata>) => () => void;
  onAnalysisResult: (listener: IpcListener<AnalysisResult>) => () => void;
  onError: (listener: IpcListener<string>) => () => void;
}

interface WorkflowAISuggestions {
  onNew: (listener: IpcListener<Suggestion>) => () => void;
  feedback: (id: string, feedback: 'helpful' | 'not-helpful') => Promise<{ success: boolean; error?: string }>;
  dismiss: (id: string) => Promise<{ success: boolean; error?: string }>;
  getRecent: (limit?: number) => Promise<Suggestion[]>;
}

interface WorkflowAIChat {
  send: (message: string) => Promise<{ success: boolean; messageId?: string; error?: string }>;
  onStreamChunk: (listener: IpcListener<string>) => () => void;
  onStreamEnd: (listener: () => void) => () => void;
  onResponse: (listener: IpcListener<string>) => () => void;
  getHistory: (limit?: number) => Promise<ChatMessage[]>;
}

interface WorkflowAISettings {
  get: () => Promise<UserSettings | null>;
  update: (partial: Partial<UserSettings>) => Promise<{ success: boolean; error?: string }>;
  setApiKey: (key: string) => Promise<{ success: boolean; error?: string }>;
  testApiKey: (key: string) => Promise<{ success: boolean; valid: boolean; error?: string }>;
}

interface WorkflowAISession {
  getCurrent: () => Promise<SessionData | null>;
  getSummary: () => Promise<SessionData | null>;
}

interface WorkflowAIApp {
  onDetected: (listener: IpcListener<{ name: string; category: AppCategory; windowTitle: string }>) => () => void;
}

interface WorkflowAIWindow {
  minimize: () => void;
  toggleOverlay: () => void;
}

interface WorkflowAINavigation {
  onNavigate: (listener: IpcListener<string>) => () => void;
}

export interface WorkflowAIApi {
  monitoring: WorkflowAIMonitoring;
  capture: WorkflowAICapture;
  suggestions: WorkflowAISuggestions;
  chat: WorkflowAIChat;
  settings: WorkflowAISettings;
  session: WorkflowAISession;
  app: WorkflowAIApp;
  window: WorkflowAIWindow;
  navigation: WorkflowAINavigation;
}

declare global {
  interface Window {
    workflowAI: WorkflowAIApi;
  }
}
