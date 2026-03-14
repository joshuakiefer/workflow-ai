// ============================================================
// WorkFlow AI — StatusBar
// Thin strip at the bottom of the expanded panel.
// Shows monitoring status, active app, last capture time,
// and API cost this session.
// ============================================================

import type { MonitoringStatus } from '../../shared/types';
import type { ActiveApp } from '../hooks/useWorkflowAI';

interface StatusBarProps {
  monitoringStatus: MonitoringStatus;
  activeApp: ActiveApp | null;
  lastCaptureTime: string | null;
  estimatedCost: number;
}

const STATUS_STYLE: Record<MonitoringStatus, { dot: string; text: string; label: string }> = {
  active: { dot: 'bg-green-400 animate-pulse', text: 'text-green-400', label: 'Monitoring' },
  paused: { dot: 'bg-yellow-400', text: 'text-yellow-400', label: 'Paused' },
  off: { dot: 'bg-gray-600', text: 'text-gray-500', label: 'Off' },
  initializing: { dot: 'bg-purple-400 animate-pulse', text: 'text-purple-400', label: 'Starting' },
};

function formatRelativeTime(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}

function formatCost(usd: number): string {
  if (usd < 0.001) return '$0.00';
  if (usd < 0.01) return `$${(usd * 100).toFixed(1)}¢`;
  return `$${usd.toFixed(2)}`;
}

export default function StatusBar({
  monitoringStatus,
  activeApp,
  lastCaptureTime,
  estimatedCost,
}: StatusBarProps) {
  const style = STATUS_STYLE[monitoringStatus];

  return (
    <div
      className="shrink-0 flex items-center gap-3 px-3 py-1.5 border-t border-white/06 no-drag"
      role="status"
      aria-label="WorkFlow AI status bar"
    >
      {/* Monitoring status */}
      <div className="flex items-center gap-1.5">
        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
        <span className={`text-[11px] font-medium ${style.text}`}>{style.label}</span>
      </div>

      {/* Separator */}
      <span className="w-px h-3 bg-white/10" aria-hidden="true" />

      {/* Active app */}
      <div className="flex items-center gap-1 min-w-0 flex-1">
        {activeApp ? (
          <>
            <span className="text-[10px] text-gray-600">in</span>
            <span
              className="text-[11px] text-gray-400 truncate"
              title={activeApp.windowTitle}
            >
              {activeApp.name}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-gray-700">No app detected</span>
        )}
      </div>

      {/* Last capture time */}
      {lastCaptureTime && (
        <div className="flex items-center gap-1 shrink-0">
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <circle cx="5" cy="5" r="4" stroke="currentColor" strokeWidth="1" className="text-gray-700"/>
            <path d="M5 3V5L6.5 6.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" className="text-gray-700"/>
          </svg>
          <span className="text-[10px] text-gray-700">
            {formatRelativeTime(lastCaptureTime)}
          </span>
        </div>
      )}

      {/* Separator */}
      <span className="w-px h-3 bg-white/10" aria-hidden="true" />

      {/* API cost */}
      <span className="text-[11px] text-gray-600 shrink-0" title="Estimated API cost this session">
        {formatCost(estimatedCost)}
      </span>
    </div>
  );
}
