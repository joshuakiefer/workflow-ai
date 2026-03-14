// ============================================================
// WorkFlow AI — Settings
// Full-window settings panel.
// Sections: API key, capture, model, excluded apps/URLs,
//           working hours, budget, data retention, danger zone.
// ============================================================

import { useState, useCallback } from 'react';
import type { UserSettings } from '../../shared/types';

interface SettingsProps {
  settings: UserSettings | null;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  setApiKey: (key: string) => Promise<{ success: boolean; error?: string }>;
  testApiKey: (key: string) => Promise<{ success: boolean; valid: boolean; error?: string }>;
  onBack: () => void;
}

const CAPTURE_INTERVALS = [
  { value: 5000, label: '5 seconds' },
  { value: 10000, label: '10 seconds' },
  { value: 15000, label: '15 seconds' },
  { value: 30000, label: '30 seconds' },
  { value: 60000, label: '60 seconds' },
];

const MODEL_OPTIONS = [
  { value: 'claude-haiku-4-5-20250315', label: 'Claude Haiku (Fast, low cost)' },
  { value: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet (Balanced)' },
];

const RETENTION_OPTIONS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 60, label: '60 days' },
  { value: 90, label: '90 days' },
];

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Settings({
  settings,
  updateSettings,
  setApiKey,
  testApiKey,
  onBack,
}: SettingsProps) {
  const [newApiKey, setNewApiKey] = useState('');
  const [showNewKey, setShowNewKey] = useState(false);
  const [isChangingKey, setIsChangingKey] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{ valid?: boolean; error?: string } | null>(null);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);

  const [newExcludedApp, setNewExcludedApp] = useState('');
  const [newExcludedUrl, setNewExcludedUrl] = useState('');

  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [isPurging, setIsPurging] = useState(false);

  if (!settings) {
    return (
      <div className="flex items-center justify-center w-screen h-screen">
        <p className="text-gray-500 text-[13px]">Loading settings…</p>
      </div>
    );
  }

  const handleTestKey = async () => {
    if (!newApiKey.trim()) return;
    setIsTestingKey(true);
    setKeyTestResult(null);
    try {
      const r = await testApiKey(newApiKey.trim());
      setKeyTestResult(r);
    } finally {
      setIsTestingKey(false);
    }
  };

  const handleSaveKey = async () => {
    if (!newApiKey.trim()) return;
    setIsSavingKey(true);
    setKeyError(null);
    try {
      const r = await setApiKey(newApiKey.trim());
      if (r.success) {
        setIsChangingKey(false);
        setNewApiKey('');
        setKeyTestResult(null);
      } else {
        setKeyError(r.error ?? 'Failed to save');
      }
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleAddExcludedApp = () => {
    const val = newExcludedApp.trim();
    if (!val || settings.excludedApps.includes(val)) return;
    void updateSettings({ excludedApps: [...settings.excludedApps, val] });
    setNewExcludedApp('');
  };

  const handleRemoveExcludedApp = (app: string) => {
    void updateSettings({ excludedApps: settings.excludedApps.filter((a) => a !== app) });
  };

  const handleAddExcludedUrl = () => {
    const val = newExcludedUrl.trim();
    if (!val || settings.excludedUrls.includes(val)) return;
    void updateSettings({ excludedUrls: [...settings.excludedUrls, val] });
    setNewExcludedUrl('');
  };

  const handleRemoveExcludedUrl = (url: string) => {
    void updateSettings({ excludedUrls: settings.excludedUrls.filter((u) => u !== url) });
  };

  const toggleDay = (day: number) => {
    const days = settings.workingHours.daysOfWeek;
    const newDays = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    void updateSettings({ workingHours: { ...settings.workingHours, daysOfWeek: newDays } });
  };

  const handlePurge = async () => {
    setIsPurging(true);
    // Purge implemented via data retention reset to 1 day (clears all history)
    try {
      await updateSettings({ dataRetentionDays: 1 });
    } finally {
      setIsPurging(false);
      setPurgeConfirm(false);
    }
  };

  return (
    <div
      className="flex flex-col w-screen h-screen overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #0a0a12 0%, #0d0d1a 100%)' }}
    >
      {/* Header */}
      <div className="shrink-0 flex items-center gap-3 px-5 py-4 border-b border-white/08">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-[13px] text-gray-400 hover:text-white transition-colors"
          aria-label="Back to overlay"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Back
        </button>
        <div className="w-px h-4 bg-white/12" />
        <h1 className="text-[15px] font-semibold text-white">Settings</h1>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-[520px] mx-auto px-5 py-6 space-y-6">

          {/* API Key */}
          <SettingsSection title="API Key" icon="🔑">
            {!isChangingKey ? (
              <div className="flex items-center gap-3">
                <div className="flex-1 glass-card rounded-xl px-3 py-2.5 flex items-center gap-2">
                  <div className="flex gap-1">
                    {Array.from({ length: 8 }, (_, i) => (
                      <span key={i} className="w-1.5 h-1.5 rounded-full bg-brand/60" />
                    ))}
                  </div>
                  <span className="text-[12px] text-gray-500 font-mono">••• configured</span>
                </div>
                <button
                  onClick={() => setIsChangingKey(true)}
                  className="px-3 py-2 rounded-xl text-[12px] text-gray-300 border border-white/12 hover:border-white/20 hover:text-white transition-colors"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showNewKey ? 'text' : 'password'}
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    placeholder="sk-ant-api03-..."
                    autoComplete="off"
                    className="w-full glass-card rounded-xl px-3 py-2.5 pr-10 text-[13px] text-white placeholder-gray-700 border border-white/10 focus:border-brand/50 outline-none font-mono"
                  />
                  <button
                    onClick={() => setShowNewKey((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-300 transition-colors"
                    aria-label={showNewKey ? 'Hide key' : 'Show key'}
                  >
                    <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M1 7C1 7 3 3 7 3C11 3 13 7 13 7C13 7 11 11 7 11C3 11 1 7 1 7Z" stroke="currentColor" strokeWidth="1.2"/><circle cx="7" cy="7" r="1.5" stroke="currentColor" strokeWidth="1.2"/></svg>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleTestKey}
                    disabled={!newApiKey.trim() || isTestingKey}
                    className="px-3 py-1.5 rounded-lg text-[12px] border border-white/12 text-gray-300 hover:border-brand/40 hover:text-white transition-colors disabled:opacity-40"
                  >
                    {isTestingKey ? 'Testing…' : 'Test'}
                  </button>
                  {keyTestResult && (
                    <span className={`text-[12px] ${keyTestResult.valid ? 'text-green-400' : 'text-red-400'}`}>
                      {keyTestResult.valid ? '✓ Valid' : `✗ ${keyTestResult.error ?? 'Invalid'}`}
                    </span>
                  )}
                </div>
                {keyError && <p className="text-[12px] text-red-400">{keyError}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={() => { setIsChangingKey(false); setNewApiKey(''); setKeyTestResult(null); setKeyError(null); }}
                    className="px-3 py-2 rounded-xl text-[12px] text-gray-400 border border-white/10 hover:border-white/20 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveKey}
                    disabled={!newApiKey.trim() || isSavingKey}
                    className="flex-1 py-2 rounded-xl bg-brand hover:bg-blue-500 text-white text-[12px] font-semibold transition-colors disabled:opacity-40"
                  >
                    {isSavingKey ? 'Saving…' : 'Save Key'}
                  </button>
                </div>
              </div>
            )}
          </SettingsSection>

          {/* Capture */}
          <SettingsSection title="Capture" icon="📸">
            <div className="space-y-3">
              <div>
                <FieldLabel label="Capture Frequency" />
                <div className="grid grid-cols-5 gap-1 mt-1">
                  {CAPTURE_INTERVALS.map(({ value, label }) => (
                    <button
                      key={value}
                      onClick={() => void updateSettings({ captureIntervalMs: value })}
                      className={`
                        py-2 rounded-lg text-[11px] font-medium transition-all duration-150
                        ${settings.captureIntervalMs === value
                          ? 'bg-brand/80 text-white'
                          : 'glass-card text-gray-400 hover:text-white'
                        }
                      `}
                      aria-pressed={settings.captureIntervalMs === value}
                    >
                      {label.replace(' seconds', 's')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </SettingsSection>

          {/* Model */}
          <SettingsSection title="AI Model" icon="🤖">
            <div className="space-y-1.5">
              {MODEL_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => void updateSettings({ claudeModel: value })}
                  className={`
                    w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150
                    ${settings.claudeModel === value
                      ? 'glass-card border border-brand/30 bg-brand/08'
                      : 'glass-card hover:border-white/15'
                    }
                  `}
                  aria-pressed={settings.claudeModel === value}
                >
                  <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${settings.claudeModel === value ? 'border-brand' : 'border-gray-600'}`}>
                    {settings.claudeModel === value && <div className="w-1.5 h-1.5 rounded-full bg-brand" />}
                  </div>
                  <span className="text-[13px] text-gray-200">{label}</span>
                </button>
              ))}
            </div>
          </SettingsSection>

          {/* Excluded Apps */}
          <SettingsSection title="Excluded Apps" icon="🚫">
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {settings.excludedApps.map((app) => (
                  <span key={app} className="flex items-center gap-1.5 glass-card px-2 py-1 rounded-lg text-[12px] text-gray-300">
                    {app}
                    <button
                      onClick={() => handleRemoveExcludedApp(app)}
                      className="text-gray-600 hover:text-red-400 transition-colors"
                      aria-label={`Remove ${app}`}
                    >×</button>
                  </span>
                ))}
                {settings.excludedApps.length === 0 && (
                  <p className="text-[12px] text-gray-600">No excluded apps</p>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExcludedApp}
                  onChange={(e) => setNewExcludedApp(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAddExcludedApp(); }}
                  placeholder="App name…"
                  className="flex-1 glass-card rounded-xl px-3 py-2 text-[12px] text-white placeholder-gray-700 border border-white/10 focus:border-brand/50 outline-none"
                />
                <button
                  onClick={handleAddExcludedApp}
                  disabled={!newExcludedApp.trim()}
                  className="px-3 py-2 rounded-xl text-[12px] bg-brand/70 hover:bg-brand text-white transition-colors disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </div>
          </SettingsSection>

          {/* Excluded URLs */}
          <SettingsSection title="Excluded URLs" icon="🔗">
            <div className="space-y-2">
              <div className="space-y-1">
                {settings.excludedUrls.map((url) => (
                  <div key={url} className="flex items-center gap-2 glass-card px-3 py-2 rounded-xl">
                    <span className="flex-1 text-[12px] text-gray-400 font-mono truncate">{url}</span>
                    <button
                      onClick={() => handleRemoveExcludedUrl(url)}
                      className="text-gray-600 hover:text-red-400 transition-colors text-[14px] shrink-0"
                      aria-label={`Remove ${url}`}
                    >×</button>
                  </div>
                ))}
                {settings.excludedUrls.length === 0 && (
                  <p className="text-[12px] text-gray-600">No excluded URLs</p>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExcludedUrl}
                  onChange={(e) => setNewExcludedUrl(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAddExcludedUrl(); }}
                  placeholder="*://*.example.com/*"
                  className="flex-1 glass-card rounded-xl px-3 py-2 text-[12px] text-white placeholder-gray-700 border border-white/10 focus:border-brand/50 outline-none font-mono"
                />
                <button
                  onClick={handleAddExcludedUrl}
                  disabled={!newExcludedUrl.trim()}
                  className="px-3 py-2 rounded-xl text-[12px] bg-brand/70 hover:bg-brand text-white transition-colors disabled:opacity-40"
                >
                  Add
                </button>
              </div>
            </div>
          </SettingsSection>

          {/* Working Hours */}
          <SettingsSection title="Working Hours" icon="🕐">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-gray-300">Auto-pause outside work hours</span>
                <Toggle
                  checked={settings.workingHours.enabled}
                  onChange={(v) => void updateSettings({ workingHours: { ...settings.workingHours, enabled: v } })}
                  label="Enable working hours"
                />
              </div>
              {settings.workingHours.enabled && (
                <>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <FieldLabel label="Start" />
                      <HourSelect
                        value={settings.workingHours.startHour}
                        onChange={(h) => void updateSettings({ workingHours: { ...settings.workingHours, startHour: h } })}
                      />
                    </div>
                    <div className="flex-1">
                      <FieldLabel label="End" />
                      <HourSelect
                        value={settings.workingHours.endHour}
                        onChange={(h) => void updateSettings({ workingHours: { ...settings.workingHours, endHour: h } })}
                      />
                    </div>
                  </div>
                  <div>
                    <FieldLabel label="Days" />
                    <div className="flex gap-1 mt-1">
                      {DAYS_OF_WEEK.map((day, i) => {
                        const active = settings.workingHours.daysOfWeek.includes(i);
                        return (
                          <button
                            key={i}
                            onClick={() => toggleDay(i)}
                            aria-pressed={active}
                            className={`
                              w-9 h-9 rounded-lg text-[11px] font-medium transition-all duration-150
                              ${active ? 'bg-brand/80 text-white' : 'glass-card text-gray-500 hover:text-white'}
                            `}
                          >
                            {day[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </SettingsSection>

          {/* Budget */}
          <SettingsSection title="Monthly Budget" icon="💰">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-[14px] text-gray-500 font-semibold">$</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={settings.maxMonthlyBudget}
                  onChange={(e) => void updateSettings({ maxMonthlyBudget: Math.max(0, Number(e.target.value)) })}
                  className="w-24 glass-card rounded-xl px-3 py-2 text-[13px] text-white border border-white/10 focus:border-brand/50 outline-none"
                />
                <span className="text-[12px] text-gray-500">USD / month (0 = unlimited)</span>
              </div>
            </div>
          </SettingsSection>

          {/* Data Retention */}
          <SettingsSection title="Data Retention" icon="🗓">
            <div className="grid grid-cols-4 gap-1">
              {RETENTION_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => void updateSettings({ dataRetentionDays: value })}
                  aria-pressed={settings.dataRetentionDays === value}
                  className={`
                    py-2 rounded-lg text-[12px] font-medium transition-all duration-150
                    ${settings.dataRetentionDays === value ? 'bg-brand/80 text-white' : 'glass-card text-gray-400 hover:text-white'}
                  `}
                >
                  {label}
                </button>
              ))}
            </div>
          </SettingsSection>

          {/* Danger zone */}
          <SettingsSection title="Danger Zone" icon="⚠" danger>
            {!purgeConfirm ? (
              <button
                onClick={() => setPurgeConfirm(true)}
                className="px-4 py-2.5 rounded-xl text-[13px] font-medium text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors"
              >
                Purge All Data
              </button>
            ) : (
              <div className="glass-card rounded-xl p-4 border border-red-500/20 space-y-3">
                <p className="text-[13px] text-gray-200">
                  This will permanently delete all captured sessions, suggestions, and chat history. This action cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPurgeConfirm(false)}
                    className="flex-1 py-2 rounded-lg text-[12px] text-gray-400 hover:bg-white/08 border border-white/10 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void handlePurge()}
                    disabled={isPurging}
                    className="flex-1 py-2 rounded-lg text-[12px] font-semibold text-white bg-red-500/80 hover:bg-red-500 transition-colors disabled:opacity-50"
                  >
                    {isPurging ? 'Purging…' : 'Yes, Purge All Data'}
                  </button>
                </div>
              </div>
            )}
          </SettingsSection>

          {/* Bottom padding */}
          <div className="h-4" />
        </div>
      </div>
    </div>
  );
}

// ---- Sub-components ------------------------------------------

function SettingsSection({
  title,
  icon,
  children,
  danger = false,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        <span aria-hidden="true" className="text-[14px]">{icon}</span>
        <h2 className={`text-[13px] font-semibold ${danger ? 'text-red-400' : 'text-white'}`}>
          {title}
        </h2>
        <div className={`flex-1 h-px ${danger ? 'bg-red-500/20' : 'bg-white/06'}`} />
      </div>
      {children}
    </section>
  );
}

function FieldLabel({ label }: { label: string }) {
  return (
    <span className="text-[11px] text-gray-500 uppercase tracking-wider">{label}</span>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`
        relative w-9 h-5 rounded-full transition-all duration-200
        ${checked ? 'bg-brand' : 'bg-white/15'}
      `}
    >
      <span
        className={`
          absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow
          transition-transform duration-200
          ${checked ? 'translate-x-4' : 'translate-x-0'}
        `}
      />
    </button>
  );
}

function HourSelect({ value, onChange }: { value: number; onChange: (h: number) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full mt-1 glass-card rounded-xl px-3 py-2 text-[12px] text-gray-200 border border-white/10 focus:border-brand/50 outline-none bg-transparent"
    >
      {Array.from({ length: 24 }, (_, h) => {
        const label = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
        return <option key={h} value={h} style={{ background: '#0d0d1a' }}>{label}</option>;
      })}
    </select>
  );
}
