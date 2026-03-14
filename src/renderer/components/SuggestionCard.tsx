// ============================================================
// WorkFlow AI — SuggestionCard
// Individual suggestion display with type icon, feedback
// buttons (thumbs up/down), copy button, and dismiss.
// ============================================================

import { useState, useCallback } from 'react';
import type { Suggestion } from '../../shared/types';

interface SuggestionCardProps {
  suggestion: Suggestion;
  onFeedback: (id: string, feedback: 'helpful' | 'not-helpful') => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}

// ---- Type → color and icon mapping ---------------------------
const TYPE_CONFIG: Record<
  Suggestion['type'],
  { borderColor: string; badgeBg: string; badgeText: string; icon: string; label: string }
> = {
  tip: {
    borderColor: '#5c7cfa',
    badgeBg: 'rgba(92,124,250,0.15)',
    badgeText: '#93a8fb',
    icon: '💡',
    label: 'Tip',
  },
  formula: {
    borderColor: '#10b981',
    badgeBg: 'rgba(16,185,129,0.15)',
    badgeText: '#34d399',
    icon: 'ƒx',
    label: 'Formula',
  },
  shortcut: {
    borderColor: '#f59e0b',
    badgeBg: 'rgba(245,158,11,0.15)',
    badgeText: '#fbbf24',
    icon: '⌨',
    label: 'Shortcut',
  },
  pattern: {
    borderColor: '#8b5cf6',
    badgeBg: 'rgba(139,92,246,0.15)',
    badgeText: '#a78bfa',
    icon: '◈',
    label: 'Pattern',
  },
  error: {
    borderColor: '#ef4444',
    badgeBg: 'rgba(239,68,68,0.15)',
    badgeText: '#f87171',
    icon: '⚠',
    label: 'Error',
  },
  automation: {
    borderColor: '#06b6d4',
    badgeBg: 'rgba(6,182,212,0.15)',
    badgeText: '#22d3ee',
    icon: '⚡',
    label: 'Automation',
  },
};

export default function SuggestionCard({
  suggestion,
  onFeedback,
  onDismiss,
}: SuggestionCardProps) {
  const [copied, setCopied] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<'helpful' | 'not-helpful' | null>(
    suggestion.feedback ?? null,
  );
  const [isVisible, setIsVisible] = useState(true);

  const config = TYPE_CONFIG[suggestion.type];

  const handleCopy = useCallback(async () => {
    if (!suggestion.copyContent) return;
    try {
      await navigator.clipboard.writeText(suggestion.copyContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for environments without clipboard API
      const el = document.createElement('textarea');
      el.value = suggestion.copyContent;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }, [suggestion.copyContent]);

  const handleFeedback = useCallback(
    async (fb: 'helpful' | 'not-helpful') => {
      setFeedbackGiven(fb);
      await onFeedback(suggestion.id, fb);
    },
    [suggestion.id, onFeedback],
  );

  const handleDismiss = useCallback(async () => {
    setIsVisible(false);
    // Small delay so the fade animation can complete
    setTimeout(() => onDismiss(suggestion.id), 180);
  }, [suggestion.id, onDismiss]);

  if (!isVisible) {
    return null;
  }

  return (
    <div
      className="relative glass-card rounded-xl overflow-hidden animate-slide-in-up transition-all duration-200"
      style={{ borderLeft: `3px solid ${config.borderColor}` }}
      role="article"
      aria-label={`${config.label} suggestion: ${suggestion.title}`}
    >
      <div className="p-3">
        {/* Header row */}
        <div className="flex items-start gap-2">
          {/* Type badge */}
          <span
            className="shrink-0 flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md"
            style={{ background: config.badgeBg, color: config.badgeText }}
          >
            <span aria-hidden="true">{config.icon}</span>
            {config.label}
          </span>

          {/* Confidence dots */}
          <ConfidenceDots confidence={suggestion.confidence} />

          {/* Dismiss button */}
          <button
            onClick={handleDismiss}
            className="ml-auto p-1 text-gray-600 hover:text-gray-300 transition-colors rounded"
            aria-label="Dismiss suggestion"
            title="Dismiss"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Title */}
        <h3 className="text-[13px] font-semibold text-white mt-2 mb-1 leading-snug">
          {suggestion.title}
        </h3>

        {/* Description */}
        <p className="text-[12px] text-gray-400 leading-relaxed">
          {suggestion.description}
        </p>

        {/* Copy-ready content block */}
        {suggestion.copyContent && (
          <div className="mt-2 p-2 rounded-lg bg-black/40 border border-white/08 flex items-start gap-2">
            <code className="flex-1 text-[11px] font-mono text-green-300 whitespace-pre-wrap break-all leading-relaxed">
              {suggestion.copyContent}
            </code>
            <button
              onClick={handleCopy}
              className={`
                shrink-0 flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium
                transition-all duration-150
                ${copied
                  ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                  : 'bg-white/08 text-gray-400 hover:bg-white/12 hover:text-white border border-white/10'
                }
              `}
              aria-label={copied ? 'Copied!' : 'Copy to clipboard'}
            >
              {copied ? (
                <>
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                    <path d="M2 5L4 7L8 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Copied
                </>
              ) : (
                <>
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                    <rect x="1" y="3" width="6" height="6" rx="1" stroke="currentColor" strokeWidth="1.2"/>
                    <path d="M3 3V2a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                  </svg>
                  Copy
                </>
              )}
            </button>
          </div>
        )}

        {/* Feedback buttons */}
        <div className="flex items-center gap-1.5 mt-2.5">
          <span className="text-[11px] text-gray-600 mr-0.5">Helpful?</span>
          <FeedbackButton
            type="helpful"
            active={feedbackGiven === 'helpful'}
            disabled={feedbackGiven !== null}
            onClick={() => handleFeedback('helpful')}
          />
          <FeedbackButton
            type="not-helpful"
            active={feedbackGiven === 'not-helpful'}
            disabled={feedbackGiven !== null}
            onClick={() => handleFeedback('not-helpful')}
          />
          {feedbackGiven && (
            <span className="text-[11px] text-gray-500 ml-1">Thanks!</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Sub-components ------------------------------------------

function ConfidenceDots({ confidence }: { confidence: number }) {
  const filled = Math.round(confidence * 5);
  return (
    <div className="flex items-center gap-0.5 mt-1" title={`Confidence: ${Math.round(confidence * 100)}%`} aria-label={`${Math.round(confidence * 100)}% confidence`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={`w-1 h-1 rounded-full ${i < filled ? 'bg-brand' : 'bg-gray-700'}`}
        />
      ))}
    </div>
  );
}

interface FeedbackButtonProps {
  type: 'helpful' | 'not-helpful';
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}

function FeedbackButton({ type, active, disabled, onClick }: FeedbackButtonProps) {
  const isThumbsUp = type === 'helpful';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={isThumbsUp ? 'Mark helpful' : 'Mark not helpful'}
      className={`
        p-1.5 rounded-lg text-[13px] transition-all duration-150
        ${disabled && !active ? 'opacity-30 cursor-default' : ''}
        ${active
          ? isThumbsUp
            ? 'bg-green-500/20 text-green-400'
            : 'bg-red-500/20 text-red-400'
          : 'hover:bg-white/10 text-gray-600 hover:text-gray-300'
        }
      `}
    >
      {isThumbsUp ? '👍' : '👎'}
    </button>
  );
}
