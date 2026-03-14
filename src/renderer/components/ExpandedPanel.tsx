// ============================================================
// WorkFlow AI — ExpandedPanel
// The main overlay panel. Slides out from the compact pill.
// Glassmorphism background, three tabs (Suggestions/Chat/Session),
// draggable header, collapse button.
// ============================================================

import { useState } from 'react';
import type { Suggestion, ChatMessage, SessionData, UserSettings, MonitoringStatus } from '../../shared/types';
import type { ActiveApp } from '../hooks/useWorkflowAI';
import SuggestionsList from './SuggestionsList';
import ChatPanel from './ChatPanel';
import SessionPanel from './SessionPanel';
import StatusBar from './StatusBar';

type Tab = 'suggestions' | 'chat' | 'session';

interface ExpandedPanelProps {
  suggestions: Suggestion[];
  chatMessages: ChatMessage[];
  session: SessionData | null;
  settings: UserSettings | null;
  monitoringStatus: MonitoringStatus;
  activeApp: ActiveApp | null;
  lastCaptureTime: string | null;
  isStreamingChat: boolean;
  streamingContent: string;
  onCollapse: () => void;
  onSendChat: (message: string) => Promise<void>;
  onProvideFeedback: (id: string, feedback: 'helpful' | 'not-helpful') => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
  onEndSession: () => Promise<void>;
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'suggestions', label: 'Suggestions', icon: '💡' },
  { id: 'chat', label: 'Chat', icon: '💬' },
  { id: 'session', label: 'Session', icon: '📊' },
];

export default function ExpandedPanel({
  suggestions,
  chatMessages,
  session,
  settings,
  monitoringStatus,
  activeApp,
  lastCaptureTime,
  isStreamingChat,
  streamingContent,
  onCollapse,
  onSendChat,
  onProvideFeedback,
  onDismiss,
  onEndSession,
}: ExpandedPanelProps) {
  const [activeTab, setActiveTab] = useState<Tab>('suggestions');

  const estimatedCost = session?.estimatedCost ?? 0;

  return (
    // Outer container: fixed position on screen, pointer-events-auto to capture input
    <div
      className="fixed top-4 right-16 pointer-events-auto z-40 animate-slide-in-right"
      style={{ width: 380, maxHeight: 'calc(100vh - 32px)' }}
      role="dialog"
      aria-label="WorkFlow AI panel"
    >
      <div
        className="glass-panel rounded-2xl flex flex-col overflow-hidden shadow-2xl shadow-black/60"
        style={{ maxHeight: 'calc(100vh - 32px)' }}
      >
        {/* ---- Header ---------------------------------------- */}
        <div className="drag-region flex items-center gap-2 px-4 py-3 border-b border-white/08 shrink-0">
          {/* Logo mark */}
          <WorkflowAILogoMark />

          <div className="flex-1 min-w-0">
            <h2 className="text-[13px] font-semibold text-white leading-tight">WorkFlow AI</h2>
            <p className="text-[11px] text-gray-500 leading-tight capitalize">
              {monitoringStatus === 'active' ? 'Monitoring active' :
               monitoringStatus === 'paused' ? 'Monitoring paused' :
               monitoringStatus === 'initializing' ? 'Starting up…' : 'Monitoring off'}
            </p>
          </div>

          {/* Collapse button */}
          <button
            onClick={onCollapse}
            className="no-drag w-6 h-6 flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-200 hover:bg-white/08 transition-colors"
            aria-label="Collapse panel"
            title="Collapse"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M9 3L3 3M9 3L9 9M3 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>

        {/* ---- Tab bar --------------------------------------- */}
        <div className="no-drag flex items-center gap-1 px-3 pt-2 pb-0 shrink-0">
          {TABS.map((tab) => {
            const isActive = tab.id === activeTab;
            const badge =
              tab.id === 'suggestions' && suggestions.length > 0
                ? suggestions.length
                : null;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  relative flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-[12px] font-medium
                  transition-all duration-150
                  ${isActive
                    ? 'text-white bg-white/08 border-b-2 border-brand'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-white/04'
                  }
                `}
                aria-selected={isActive}
                role="tab"
              >
                <span aria-hidden="true">{tab.icon}</span>
                {tab.label}
                {badge !== null && (
                  <span className="ml-0.5 bg-brand/80 text-white text-[10px] font-semibold px-1 py-0.5 rounded-full leading-none">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Thin separator under tabs */}
        <div className="h-px bg-white/06 shrink-0" />

        {/* ---- Tab content ----------------------------------- */}
        <div className="no-drag flex flex-col flex-1 min-h-0 overflow-hidden" role="tabpanel">
          {activeTab === 'suggestions' && (
            <SuggestionsList
              suggestions={suggestions}
              onFeedback={onProvideFeedback}
              onDismiss={onDismiss}
            />
          )}

          {activeTab === 'chat' && (
            <ChatPanel
              messages={chatMessages}
              isStreaming={isStreamingChat}
              streamingContent={streamingContent}
              onSend={onSendChat}
            />
          )}

          {activeTab === 'session' && (
            <SessionPanel
              session={session}
              onEndSession={onEndSession}
            />
          )}
        </div>

        {/* ---- Status bar ------------------------------------ */}
        <div className="no-drag">
          <StatusBar
            monitoringStatus={monitoringStatus}
            activeApp={activeApp}
            lastCaptureTime={lastCaptureTime}
            estimatedCost={estimatedCost}
          />
        </div>
      </div>
    </div>
  );
}

// ---- Inline logo mark ----------------------------------------
function WorkflowAILogoMark() {
  return (
    <div className="shrink-0 w-7 h-7 rounded-lg bg-brand/20 border border-brand/30 flex items-center justify-center">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <rect x="1" y="5" width="2" height="7" rx="1" fill="#5c7cfa" />
        <rect x="6" y="2" width="2" height="10" rx="1" fill="#5c7cfa" fillOpacity="0.8" />
        <rect x="11" y="7" width="2" height="5" rx="1" fill="#5c7cfa" fillOpacity="0.5" />
      </svg>
    </div>
  );
}
