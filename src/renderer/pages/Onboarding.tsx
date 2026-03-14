// ============================================================
// WorkFlow AI — Onboarding
// 4-step first-run setup wizard.
// Step 1: Welcome + privacy
// Step 2: Enter Claude API key
// Step 3: Excluded apps
// Step 4: Ready to go
// ============================================================

import { useState, useCallback } from 'react';
import type { UserSettings } from '../../shared/types';
import { DEFAULT_SETTINGS } from '../../shared/types';

interface OnboardingProps {
  setApiKey: (key: string) => Promise<{ success: boolean; error?: string }>;
  testApiKey: (key: string) => Promise<{ success: boolean; valid: boolean; error?: string }>;
  onComplete: () => void;
}

type Step = 1 | 2 | 3 | 4;

const DEFAULT_EXCLUDED_APPS = DEFAULT_SETTINGS.excludedApps;

const COMMON_SENSITIVE_APPS = [
  { name: '1Password', description: 'Password manager' },
  { name: 'KeePass', description: 'Password manager' },
  { name: 'Bitwarden', description: 'Password manager' },
  { name: 'LastPass', description: 'Password manager' },
  { name: 'Signal', description: 'Private messaging' },
  { name: 'Telegram', description: 'Messaging app' },
  { name: 'Personal Banking', description: 'Banking sites' },
  { name: 'ProtonMail', description: 'Encrypted email' },
];

export default function Onboarding({ setApiKey, testApiKey, onComplete }: OnboardingProps) {
  const [step, setStep] = useState<Step>(1);
  const [apiKey, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; valid?: boolean; error?: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [excludedApps, setExcludedApps] = useState<string[]>(DEFAULT_EXCLUDED_APPS);

  const handleTestKey = useCallback(async () => {
    if (!apiKey.trim()) return;
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await testApiKey(apiKey.trim());
      setTestResult(result);
    } catch (e) {
      setTestResult({ success: false, error: e instanceof Error ? e.message : 'Test failed' });
    } finally {
      setIsTesting(false);
    }
  }, [apiKey, testApiKey]);

  const handleSaveKeyAndContinue = useCallback(async () => {
    if (!apiKey.trim()) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const result = await setApiKey(apiKey.trim());
      if (result.success) {
        setStep(3);
      } else {
        setSaveError(result.error ?? 'Failed to save API key');
      }
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Unexpected error');
    } finally {
      setIsSaving(false);
    }
  }, [apiKey, setApiKey]);

  const toggleExcludedApp = useCallback((appName: string) => {
    setExcludedApps((prev) =>
      prev.includes(appName) ? prev.filter((a) => a !== appName) : [...prev, appName],
    );
  }, []);

  const progressPct = ((step - 1) / 3) * 100;

  return (
    <div
      className="flex flex-col w-screen h-screen overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #0a0a12 0%, #0d0d1a 100%)' }}
    >
      {/* Progress bar */}
      <div className="h-1 bg-white/06 shrink-0">
        <div
          className="h-full bg-brand transition-all duration-500 ease-out"
          style={{ width: `${progressPct}%` }}
          role="progressbar"
          aria-valuenow={step - 1}
          aria-valuemin={0}
          aria-valuemax={3}
          aria-label={`Step ${step} of 4`}
        />
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 py-6 overflow-y-auto scrollbar-thin">
        <div className="w-full max-w-[420px] animate-fade-in">
          {/* Step indicators */}
          <StepIndicator current={step} total={4} />

          {/* Step content */}
          {step === 1 && <StepWelcome onNext={() => setStep(2)} />}
          {step === 2 && (
            <StepApiKey
              apiKey={apiKey}
              showKey={showKey}
              isTesting={isTesting}
              testResult={testResult}
              isSaving={isSaving}
              saveError={saveError}
              onApiKeyChange={(v) => { setApiKeyInput(v); setTestResult(null); }}
              onToggleShow={() => setShowKey((p) => !p)}
              onTest={handleTestKey}
              onNext={handleSaveKeyAndContinue}
              onBack={() => setStep(1)}
            />
          )}
          {step === 3 && (
            <StepExcludedApps
              excludedApps={excludedApps}
              onToggle={toggleExcludedApp}
              onNext={() => setStep(4)}
              onBack={() => setStep(2)}
            />
          )}
          {step === 4 && (
            <StepReady onComplete={onComplete} />
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Step sub-components -------------------------------------

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-8">
      {Array.from({ length: total }, (_, i) => {
        const stepNum = i + 1;
        const done = stepNum < current;
        const active = stepNum === current;
        return (
          <div key={i} className="flex items-center gap-2">
            <div
              className={`
                w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold
                transition-all duration-300
                ${active ? 'bg-brand text-white' : done ? 'bg-brand/30 text-brand' : 'bg-white/08 text-gray-600'}
              `}
              aria-current={active ? 'step' : undefined}
            >
              {done ? '✓' : stepNum}
            </div>
            {i < total - 1 && (
              <div className={`w-8 h-px ${done ? 'bg-brand/50' : 'bg-white/10'} transition-colors duration-300`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// Step 1: Welcome
function StepWelcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="text-center space-y-6">
      <div className="flex justify-center">
        <div className="w-16 h-16 rounded-2xl bg-brand/15 border border-brand/25 flex items-center justify-center">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="4" y="10" width="4" height="14" rx="2" fill="#5c7cfa" fillOpacity="0.5" />
            <rect x="14" y="6" width="4" height="18" rx="2" fill="#5c7cfa" fillOpacity="0.8" />
            <rect x="24" y="14" width="4" height="10" rx="2" fill="#5c7cfa" fillOpacity="0.4" />
          </svg>
        </div>
      </div>

      <div>
        <h1 className="text-[22px] font-bold text-white mb-2">Welcome to WorkFlow AI</h1>
        <p className="text-[14px] text-gray-400 leading-relaxed">
          Your intelligent productivity assistant that watches your screen and provides real-time suggestions tailored to your work.
        </p>
      </div>

      <div className="space-y-3 text-left">
        <FeatureLine icon="💡" title="Smart suggestions" desc="Formulas, shortcuts, and patterns — exactly when you need them." />
        <FeatureLine icon="💬" title="Context-aware chat" desc="Ask questions about your work with full screen context." />
        <FeatureLine icon="📊" title="Workflow insights" desc="Track your productivity and understand your patterns." />
      </div>

      <div className="glass-card rounded-xl p-4 text-left space-y-2">
        <div className="flex items-start gap-2">
          <span className="text-[14px]" aria-hidden="true">🔒</span>
          <div>
            <p className="text-[12px] font-semibold text-gray-200">Privacy first</p>
            <p className="text-[12px] text-gray-500 leading-relaxed">
              Screen captures are only sent to Claude for analysis and never stored permanently. You control which apps are monitored.
            </p>
          </div>
        </div>
      </div>

      <button
        onClick={onNext}
        className="w-full py-3 rounded-xl bg-brand hover:bg-blue-500 text-white text-[14px] font-semibold transition-all duration-150 active:scale-98"
      >
        Get Started
      </button>
    </div>
  );
}

function FeatureLine({ icon, title, desc }: { icon: string; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="text-[16px] mt-0.5 shrink-0" aria-hidden="true">{icon}</span>
      <div>
        <p className="text-[13px] font-medium text-gray-200">{title}</p>
        <p className="text-[12px] text-gray-500">{desc}</p>
      </div>
    </div>
  );
}

// Step 2: API Key
interface StepApiKeyProps {
  apiKey: string;
  showKey: boolean;
  isTesting: boolean;
  testResult: { success: boolean; valid?: boolean; error?: string } | null;
  isSaving: boolean;
  saveError: string | null;
  onApiKeyChange: (v: string) => void;
  onToggleShow: () => void;
  onTest: () => void;
  onNext: () => void;
  onBack: () => void;
}

function StepApiKey({
  apiKey, showKey, isTesting, testResult, isSaving, saveError,
  onApiKeyChange, onToggleShow, onTest, onNext, onBack,
}: StepApiKeyProps) {
  const isValid = testResult?.valid === true;

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-[20px] font-bold text-white mb-1">Connect Claude API</h2>
        <p className="text-[13px] text-gray-400 leading-relaxed">
          WorkFlow AI uses Claude to analyze your screen. Enter your Anthropic API key to get started.
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-[12px] text-gray-400 font-medium" htmlFor="api-key-input">
          Anthropic API Key
        </label>
        <div className="relative">
          <input
            id="api-key-input"
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => onApiKeyChange(e.target.value)}
            placeholder="sk-ant-api03-..."
            autoComplete="off"
            spellCheck={false}
            className="
              w-full glass-card rounded-xl px-3 py-2.5 pr-10
              text-[13px] text-white placeholder-gray-700
              border border-white/10 focus:border-brand/50 focus:outline-none
              transition-colors duration-150 font-mono
            "
          />
          <button
            onClick={onToggleShow}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-300 transition-colors"
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
          >
            {showKey ? (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1 7C1 7 3 3 7 3C11 3 13 7 13 7C13 7 11 11 7 11C3 11 1 7 1 7Z" stroke="currentColor" strokeWidth="1.2"/><circle cx="7" cy="7" r="1.5" stroke="currentColor" strokeWidth="1.2"/><line x1="2" y1="2" x2="12" y2="12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1 7C1 7 3 3 7 3C11 3 13 7 13 7C13 7 11 11 7 11C3 11 1 7 1 7Z" stroke="currentColor" strokeWidth="1.2"/><circle cx="7" cy="7" r="1.5" stroke="currentColor" strokeWidth="1.2"/></svg>
            )}
          </button>
        </div>

        {/* Test button */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTest}
            disabled={!apiKey.trim() || isTesting}
            className="
              flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px]
              border border-white/15 text-gray-300 hover:border-brand/40 hover:text-white
              transition-colors disabled:opacity-40 disabled:cursor-not-allowed
            "
          >
            {isTesting ? (
              <><LoadingSpinner size={10} />Testing…</>
            ) : (
              <>Test Key</>
            )}
          </button>
          {testResult && (
            <span className={`text-[12px] ${isValid ? 'text-green-400' : 'text-red-400'}`}>
              {isValid ? '✓ Valid' : `✗ ${testResult.error ?? 'Invalid key'}`}
            </span>
          )}
        </div>

        {saveError && (
          <p className="text-[12px] text-red-400">{saveError}</p>
        )}

        <p className="text-[11px] text-gray-600">
          Get your key at{' '}
          <span className="text-brand/70">console.anthropic.com</span>
        </p>
      </div>

      <div className="flex gap-2">
        <button
          onClick={onBack}
          className="px-4 py-2.5 rounded-xl text-[13px] text-gray-400 hover:text-white border border-white/10 hover:border-white/20 transition-colors"
        >
          Back
        </button>
        <button
          onClick={onNext}
          disabled={!apiKey.trim() || isSaving}
          className="flex-1 py-2.5 rounded-xl bg-brand hover:bg-blue-500 text-white text-[13px] font-semibold transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSaving ? <><LoadingSpinner size={12} />Saving…</> : 'Save & Continue'}
        </button>
      </div>
    </div>
  );
}

// Step 3: Excluded Apps
interface StepExcludedAppsProps {
  excludedApps: string[];
  onToggle: (app: string) => void;
  onNext: () => void;
  onBack: () => void;
}

function StepExcludedApps({ excludedApps, onToggle, onNext, onBack }: StepExcludedAppsProps) {
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-[20px] font-bold text-white mb-1">Privacy Controls</h2>
        <p className="text-[13px] text-gray-400 leading-relaxed">
          Choose apps to exclude from monitoring. WorkFlow AI will never capture screens from these apps.
        </p>
      </div>

      <div className="space-y-2">
        {COMMON_SENSITIVE_APPS.map(({ name, description }) => {
          const checked = excludedApps.includes(name);
          return (
            <button
              key={name}
              onClick={() => onToggle(name)}
              className={`
                w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left
                transition-all duration-150
                ${checked
                  ? 'glass-card border border-brand/30 bg-brand/08'
                  : 'glass-card hover:border-white/15'
                }
              `}
              aria-pressed={checked}
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-all ${checked ? 'border-brand bg-brand/80' : 'border-gray-600'}`}>
                {checked && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                    <path d="M2 5L4 7L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-gray-200 font-medium">{name}</p>
                <p className="text-[11px] text-gray-600">{description}</p>
              </div>
              {checked && <span className="text-[10px] text-brand shrink-0">Excluded</span>}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button onClick={onBack} className="px-4 py-2.5 rounded-xl text-[13px] text-gray-400 hover:text-white border border-white/10 hover:border-white/20 transition-colors">
          Back
        </button>
        <button onClick={onNext} className="flex-1 py-2.5 rounded-xl bg-brand hover:bg-blue-500 text-white text-[13px] font-semibold transition-all duration-150">
          Continue
        </button>
      </div>
    </div>
  );
}

// Step 4: Ready
function StepReady({ onComplete }: { onComplete: () => void }) {
  return (
    <div className="text-center space-y-6">
      <div className="flex justify-center">
        <div className="w-16 h-16 rounded-full bg-green-500/15 border border-green-500/30 flex items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <path d="M6 14L11 19L22 8" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </div>

      <div>
        <h2 className="text-[22px] font-bold text-white mb-2">You're all set!</h2>
        <p className="text-[13px] text-gray-400 leading-relaxed">
          WorkFlow AI is ready to help. It will appear as a small icon in the corner of your screen while you work.
        </p>
      </div>

      <div className="space-y-3 text-left">
        <TipLine icon="→" text="Click the overlay icon to see suggestions" />
        <TipLine icon="→" text={`Use Ctrl+Shift+Space to open chat instantly`} />
        <TipLine icon="→" text="Right-click the icon to pause or open settings" />
      </div>

      <button
        onClick={onComplete}
        className="w-full py-3 rounded-xl bg-brand hover:bg-blue-500 text-white text-[14px] font-semibold transition-all duration-150 active:scale-98"
      >
        Start Monitoring
      </button>
    </div>
  );
}

function TipLine({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="text-brand text-[14px] font-bold shrink-0" aria-hidden="true">{icon}</span>
      <p className="text-[13px] text-gray-400">{text}</p>
    </div>
  );
}

function LoadingSpinner({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      className="animate-spin"
      aria-hidden="true"
    >
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.3" />
      <path d="M7 1.5A5.5 5.5 0 0112.5 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
