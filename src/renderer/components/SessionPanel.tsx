// ============================================================
// WorkFlow AI — SessionPanel
// Session tab content. Shows stats, a CSS bar chart for
// time-by-app, and an End Session button.
// ============================================================

import { useState, useEffect } from 'react';
import type { SessionData } from '../../shared/types';

interface SessionPanelProps {
  session: SessionData | null;
  onEndSession: () => Promise<void>;
}

function formatDuration(startTime: string): string {
  const seconds = Math.floor((Date.now() - new Date(startTime).getTime()) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatCost(usd: number): string {
  if (usd < 0.01) return `$0.00`;
  return `$${usd.toFixed(2)}`;
}

// Friendly display names for app categories
const APP_DISPLAY: Record<string, string> = {
  excel: 'Excel',
  'google-sheets': 'Google Sheets',
  quickbooks: 'QuickBooks',
  browser: 'Browser',
  word: 'Word',
  powerpoint: 'PowerPoint',
  'pdf-viewer': 'PDF Viewer',
  email: 'Email',
  unknown: 'Other',
};

export default function SessionPanel({
  session,
  onEndSession,
}: SessionPanelProps) {
  const [duration, setDuration] = useState('');
  const [isEnding, setIsEnding] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // ---- Live duration ticker ----------------------------------
  useEffect(() => {
    if (!session?.startTime) return;
    setDuration(formatDuration(session.startTime));
    const interval = setInterval(() => {
      setDuration(formatDuration(session.startTime));
    }, 1000);
    return () => clearInterval(interval);
  }, [session?.startTime]);

  if (!session) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
        <p className="text-[13px] text-gray-500">No active session</p>
        <p className="text-[12px] text-gray-600 mt-1">Start monitoring to begin a session.</p>
      </div>
    );
  }

  const acceptRate =
    session.suggestionsGenerated > 0
      ? Math.round((session.suggestionsAccepted / session.suggestionsGenerated) * 100)
      : 0;

  // Sort apps by time desc
  const appEntries = Object.entries(session.appTimeMap)
    .sort(([, a], [, b]) => b - a)
    .filter(([, t]) => t > 0);

  const totalAppTime = appEntries.reduce((sum, [, t]) => sum + t, 0);

  const handleEndSession = async () => {
    setIsEnding(true);
    try {
      await onEndSession();
    } finally {
      setIsEnding(false);
      setShowConfirm(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-4">
      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="Duration" value={duration} icon="⏱" />
        <StatCard
          label="Suggestions"
          value={String(session.suggestionsGenerated)}
          icon="💡"
          sub={`${session.suggestionsAccepted} accepted`}
        />
        <StatCard
          label="Acceptance Rate"
          value={`${acceptRate}%`}
          icon="✓"
          subColor={acceptRate >= 50 ? 'text-green-400' : 'text-gray-500'}
        />
        <StatCard
          label="API Cost"
          value={formatCost(session.estimatedCost)}
          icon="$"
          sub={`${session.apiCallCount} calls`}
        />
      </div>

      {/* Time by app chart */}
      {appEntries.length > 0 && (
        <section>
          <SectionLabel label="Time by App" />
          <div className="space-y-2 mt-2">
            {appEntries.map(([app, seconds]) => {
              const pct = totalAppTime > 0 ? (seconds / totalAppTime) * 100 : 0;
              const mins = Math.floor(seconds / 60);
              const secs = seconds % 60;
              const timeStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
              const displayName = APP_DISPLAY[app] ?? app;
              return (
                <div key={app}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[12px] text-gray-400">{displayName}</span>
                    <span className="text-[11px] text-gray-500">{timeStr}</span>
                  </div>
                  {/* CSS bar */}
                  <div className="h-1.5 rounded-full bg-white/08 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand/70 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                      role="meter"
                      aria-valuenow={Math.round(pct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${displayName}: ${Math.round(pct)}% of session time`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* End Session */}
      <section className="pb-2">
        {!showConfirm ? (
          <button
            onClick={() => setShowConfirm(true)}
            className="
              w-full py-2.5 rounded-xl text-[13px] font-medium
              border border-red-500/30 text-red-400
              hover:bg-red-500/10 transition-colors duration-150
            "
          >
            End Session
          </button>
        ) : (
          <div className="glass-card rounded-xl p-3 space-y-2">
            <p className="text-[12px] text-gray-300 text-center">End this session?</p>
            <div className="flex gap-2">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-2 rounded-lg text-[12px] text-gray-400 hover:bg-white/08 transition-colors border border-white/10"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleEndSession()}
                disabled={isEnding}
                className="flex-1 py-2 rounded-lg text-[12px] font-medium text-white bg-red-500/80 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {isEnding ? 'Ending…' : 'End Session'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

// ---- Sub-components ------------------------------------------

function SectionLabel({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">{label}</span>
      <div className="flex-1 h-px bg-white/06" />
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  icon: string;
  sub?: string;
  subColor?: string;
}

function StatCard({ label, value, icon, sub, subColor = 'text-gray-600' }: StatCardProps) {
  return (
    <div className="glass-card rounded-xl p-3">
      <div className="flex items-center gap-1.5 mb-1">
        <span className="text-[12px] opacity-50" aria-hidden="true">{icon}</span>
        <span className="text-[11px] text-gray-500 uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-[18px] font-semibold text-white leading-tight">{value}</p>
      {sub && <p className={`text-[11px] mt-0.5 ${subColor}`}>{sub}</p>}
    </div>
  );
}
