// ============================================================
// WorkFlow AI — App.tsx
// Root component. Manages top-level view routing:
//   - onboarding (first run, no API key)
//   - settings (full-window settings panel)
//   - overlay (compact + expanded overlay UI)
// ============================================================

import { useState, useEffect } from 'react';
import { useWorkflowAI } from './hooks/useWorkflowAI';
import CompactOverlay from './components/CompactOverlay';
import ExpandedPanel from './components/ExpandedPanel';
import Onboarding from './pages/Onboarding';
import Settings from './pages/Settings';

type View = 'onboarding' | 'overlay-compact' | 'overlay-expanded' | 'settings';

export default function App() {
  const workflowAI = useWorkflowAI();
  const [view, setView] = useState<View>('overlay-compact');
  const [hasCheckedApiKey, setHasCheckedApiKey] = useState(false);

  // ---- Check API key on mount -----------------------------------
  useEffect(() => {
    if (workflowAI.isLoading) return;

    if (!workflowAI.settings?.apiKeyConfigured) {
      setView('onboarding');
    } else if (view === 'onboarding') {
      // API key was just configured — move to overlay
      setView('overlay-compact');
    }

    setHasCheckedApiKey(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowAI.isLoading, workflowAI.settings?.apiKeyConfigured]);

  // ---- Listen for navigation events from tray menu --------------
  useEffect(() => {
    if (!window.workflowAI) return;
    const unsub = window.workflowAI.navigation.onNavigate((route) => {
      if (route === '/settings') setView('settings');
      else if (route === '/chat') setView('overlay-expanded');
    });
    return unsub;
  }, []);

  // ---- Loading splash -------------------------------------------
  if (workflowAI.isLoading || !hasCheckedApiKey) {
    return (
      <div className="flex items-center justify-center w-screen h-screen">
        <div className="flex flex-col items-center gap-3">
          <WorkflowAILogo size={40} />
          <p className="text-gray-400 text-xs tracking-widest uppercase animate-pulse">
            Loading…
          </p>
        </div>
      </div>
    );
  }

  // ---- Onboarding -----------------------------------------------
  if (view === 'onboarding') {
    return (
      <Onboarding
        setApiKey={workflowAI.setApiKey}
        testApiKey={workflowAI.testApiKey}
        onComplete={() => {
          workflowAI.startMonitoring();
          setView('overlay-compact');
        }}
      />
    );
  }

  // ---- Settings page --------------------------------------------
  if (view === 'settings') {
    return (
      <Settings
        settings={workflowAI.settings}
        updateSettings={workflowAI.updateSettings}
        setApiKey={workflowAI.setApiKey}
        testApiKey={workflowAI.testApiKey}
        onBack={() => setView('overlay-compact')}
      />
    );
  }

  // ---- Overlay (compact + optional expanded panel) --------------
  return (
    <div className="relative w-screen h-screen pointer-events-none">
      {/* Compact pill — always visible */}
      <CompactOverlay
        monitoringStatus={workflowAI.monitoringStatus}
        suggestionCount={workflowAI.suggestions.length}
        onExpand={() => setView('overlay-expanded')}
        onPause={workflowAI.pauseMonitoring}
        onResume={workflowAI.startMonitoring}
        onSettings={() => setView('settings')}
        onQuit={() => window.workflowAI?.window.minimize()}
        hasNewSuggestions={workflowAI.suggestions.some((s) => !s.feedback && !s.dismissed)}
      />

      {/* Expanded panel — slides in when view = overlay-expanded */}
      {view === 'overlay-expanded' && (
        <ExpandedPanel
          suggestions={workflowAI.suggestions}
          chatMessages={workflowAI.chatMessages}
          session={workflowAI.session}
          settings={workflowAI.settings}
          monitoringStatus={workflowAI.monitoringStatus}
          activeApp={workflowAI.activeApp}
          lastCaptureTime={workflowAI.lastCaptureTime}
          isStreamingChat={workflowAI.isStreamingChat}
          streamingContent={workflowAI.streamingContent}
          onCollapse={() => setView('overlay-compact')}
          onSendChat={workflowAI.sendChat}
          onProvideFeedback={workflowAI.provideFeedback}
          onDismiss={workflowAI.dismissSuggestion}
          onEndSession={workflowAI.stopMonitoring}
        />
      )}
    </div>
  );
}

// Small inline logo mark (SVG) used in loading state
function WorkflowAILogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-label="WorkFlow AI"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Rounded square background */}
      <rect width="32" height="32" rx="8" fill="#5c7cfa" fillOpacity="0.15" />
      {/* Left vertical bar */}
      <rect x="7" y="10" width="3" height="12" rx="1.5" fill="#5c7cfa" />
      {/* Middle vertical bar — taller */}
      <rect x="14.5" y="7" width="3" height="18" rx="1.5" fill="#5c7cfa" fillOpacity="0.8" />
      {/* Right vertical bar — medium */}
      <rect x="22" y="12" width="3" height="9" rx="1.5" fill="#5c7cfa" fillOpacity="0.6" />
    </svg>
  );
}
