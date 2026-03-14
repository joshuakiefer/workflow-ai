// ============================================================
// WorkFlow AI — CompactOverlay
// The small floating pill that lives in the corner.
// Color-coded by status, shows suggestion count badge,
// supports drag to reposition, right-click context menu.
// ============================================================

import { useState, useRef, useCallback, useEffect } from 'react';
import type { MonitoringStatus } from '../../shared/types';

interface CompactOverlayProps {
  monitoringStatus: MonitoringStatus;
  suggestionCount: number;
  hasNewSuggestions: boolean;
  onExpand: () => void;
  onPause: () => void;
  onResume: () => void;
  onSettings: () => void;
  onQuit: () => void;
}

// Map status → color classes
const STATUS_COLORS: Record<MonitoringStatus, { ring: string; dot: string; label: string }> = {
  active: {
    ring: 'border-blue-500/50',
    dot: 'bg-blue-400',
    label: 'Active',
  },
  paused: {
    ring: 'border-yellow-500/50',
    dot: 'bg-yellow-400',
    label: 'Paused',
  },
  off: {
    ring: 'border-gray-600/50',
    dot: 'bg-gray-500',
    label: 'Off',
  },
  initializing: {
    ring: 'border-purple-500/50',
    dot: 'bg-purple-400',
    label: 'Starting',
  },
};

interface ContextMenu {
  x: number;
  y: number;
}

export default function CompactOverlay({
  monitoringStatus,
  suggestionCount,
  hasNewSuggestions,
  onExpand,
  onPause,
  onResume,
  onSettings,
  onQuit,
}: CompactOverlayProps) {
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const colors = STATUS_COLORS[monitoringStatus];

  // ---- Close context menu on outside click ---------------
  useEffect(() => {
    if (!contextMenu) return;
    const handler = () => setContextMenu(null);
    window.addEventListener('click', handler);
    window.addEventListener('blur', handler);
    return () => {
      window.removeEventListener('click', handler);
      window.removeEventListener('blur', handler);
    };
  }, [contextMenu]);

  const handleRightClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  }, []);

  const handleContextAction = useCallback(
    (action: 'pause' | 'resume' | 'settings' | 'quit') => {
      setContextMenu(null);
      if (action === 'pause') onPause();
      else if (action === 'resume') onResume();
      else if (action === 'settings') onSettings();
      else if (action === 'quit') onQuit();
    },
    [onPause, onResume, onSettings, onQuit],
  );

  const isActive = monitoringStatus === 'active';
  const isPaused = monitoringStatus === 'paused';

  return (
    <>
      {/* The pill button */}
      <div className="fixed top-4 right-4 pointer-events-auto z-50 no-drag">
        <button
          ref={pillRef}
          onClick={onExpand}
          onContextMenu={handleRightClick}
          className={`
            relative flex items-center justify-center
            w-12 h-12 rounded-full
            glass-panel border-2 ${colors.ring}
            transition-all duration-200 ease-out
            hover:scale-105 active:scale-95
            cursor-pointer
            ${hasNewSuggestions && isActive ? 'animate-pulse-brand' : ''}
            ${isActive ? 'accent-glow-sm' : ''}
          `}
          title={`WorkFlow AI — ${colors.label}. Click to open. Right-click for options.`}
          aria-label={`WorkFlow AI status: ${colors.label}. ${suggestionCount} suggestions available.`}
        >
          {/* Status icon */}
          <WorkflowIcon status={monitoringStatus} />

          {/* Suggestion count badge */}
          {suggestionCount > 0 && (
            <span
              className="absolute -top-1 -right-1 flex items-center justify-center
                         min-w-[18px] h-[18px] px-1
                         rounded-full bg-brand text-white text-[10px] font-semibold
                         leading-none shadow-lg"
              aria-hidden="true"
            >
              {suggestionCount > 99 ? '99+' : suggestionCount}
            </span>
          )}

          {/* Live dot indicator */}
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-black/50 ${colors.dot} ${isActive ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
        </button>

        {/* Tooltip label on hover */}
        <div className="absolute top-full right-0 mt-1 pointer-events-none opacity-0 hover:opacity-100 transition-opacity">
          <span className="glass-panel text-[11px] text-gray-300 px-2 py-1 rounded whitespace-nowrap">
            WorkFlow AI · {colors.label}
          </span>
        </div>
      </div>

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          className="fixed z-[100] glass-panel rounded-xl py-1 min-w-[160px] shadow-xl shadow-black/50 pointer-events-auto no-drag animate-fade-in"
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 180), top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <ContextMenuItem
            icon="⏸"
            label={isPaused ? 'Resume Monitoring' : 'Pause Monitoring'}
            onClick={() => handleContextAction(isPaused ? 'resume' : 'pause')}
          />
          <div className="mx-2 my-1 h-px bg-white/10" />
          <ContextMenuItem
            icon="⚙"
            label="Settings"
            onClick={() => handleContextAction('settings')}
          />
          <div className="mx-2 my-1 h-px bg-white/10" />
          <ContextMenuItem
            icon="✕"
            label="Quit"
            onClick={() => handleContextAction('quit')}
            danger
          />
        </div>
      )}
    </>
  );
}

// ---- Sub-components ------------------------------------------

function WorkflowIcon({ status }: { status: MonitoringStatus }) {
  if (status === 'active') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="3" y="7" width="2.5" height="9" rx="1.25" fill="#5c7cfa" />
        <rect x="8.5" y="4" width="2.5" height="12" rx="1.25" fill="#5c7cfa" fillOpacity="0.85" />
        <rect x="14.5" y="9" width="2.5" height="7" rx="1.25" fill="#5c7cfa" fillOpacity="0.6" />
      </svg>
    );
  }
  if (status === 'paused') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <rect x="6" y="5" width="3" height="10" rx="1.5" fill="#fbbf24" />
        <rect x="11" y="5" width="3" height="10" rx="1.5" fill="#fbbf24" fillOpacity="0.6" />
      </svg>
    );
  }
  if (status === 'initializing') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="animate-spin">
        <circle cx="10" cy="10" r="7" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" strokeDasharray="22 10" />
      </svg>
    );
  }
  // off
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="6" stroke="#6b7280" strokeWidth="2" />
      <line x1="10" y1="4" x2="10" y2="7" stroke="#6b7280" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface ContextMenuItemProps {
  icon: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
}

function ContextMenuItem({ icon, label, onClick, danger = false }: ContextMenuItemProps) {
  return (
    <button
      onClick={onClick}
      className={`
        flex items-center gap-2 w-full px-3 py-2 text-left text-[13px]
        transition-colors duration-150
        ${danger ? 'text-red-400 hover:bg-red-500/10' : 'text-gray-200 hover:bg-white/08'}
        rounded-lg mx-1 my-0.5 no-drag
      `}
      style={{ width: 'calc(100% - 8px)' }}
    >
      <span className="text-[12px] opacity-60">{icon}</span>
      {label}
    </button>
  );
}
