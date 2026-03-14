// ============================================================
// WorkFlow AI — SuggestionsList
// The "Suggestions" tab content. Groups suggestions by time,
// shows empty state, and renders SuggestionCard for each item.
// ============================================================

import type { Suggestion } from '../../shared/types';
import SuggestionCard from './SuggestionCard';

interface SuggestionsListProps {
  suggestions: Suggestion[];
  onFeedback: (id: string, feedback: 'helpful' | 'not-helpful') => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
}

export default function SuggestionsList({
  suggestions,
  onFeedback,
  onDismiss,
}: SuggestionsListProps) {
  if (suggestions.length === 0) {
    return <EmptyState />;
  }

  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  const lastHour = suggestions.filter(
    (s) => new Date(s.createdAt).getTime() >= oneHourAgo,
  );
  const earlier = suggestions.filter(
    (s) => new Date(s.createdAt).getTime() < oneHourAgo,
  );

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-4">
      {lastHour.length > 0 && (
        <section>
          <TimeGroupLabel label="Last Hour" count={lastHour.length} />
          <div className="space-y-2 mt-2">
            {lastHour.map((s) => (
              <SuggestionCard
                key={s.id}
                suggestion={s}
                onFeedback={onFeedback}
                onDismiss={onDismiss}
              />
            ))}
          </div>
        </section>
      )}

      {earlier.length > 0 && (
        <section>
          <TimeGroupLabel label="Earlier Today" count={earlier.length} />
          <div className="space-y-2 mt-2">
            {earlier.map((s) => (
              <SuggestionCard
                key={s.id}
                suggestion={s}
                onFeedback={onFeedback}
                onDismiss={onDismiss}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ---- Sub-components ------------------------------------------

function TimeGroupLabel({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-medium text-gray-500 uppercase tracking-wider">
        {label}
      </span>
      <span className="text-[10px] text-gray-600 bg-white/05 px-1.5 py-0.5 rounded-full">
        {count}
      </span>
      <div className="flex-1 h-px bg-white/06" />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="w-12 h-12 rounded-2xl bg-brand/10 border border-brand/20 flex items-center justify-center mb-4">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
          <rect x="3" y="7" width="2.5" height="10" rx="1.25" fill="#5c7cfa" fillOpacity="0.5" />
          <rect x="9.5" y="4" width="2.5" height="13" rx="1.25" fill="#5c7cfa" fillOpacity="0.7" />
          <rect x="16" y="9" width="2.5" height="8" rx="1.25" fill="#5c7cfa" fillOpacity="0.4" />
        </svg>
      </div>
      <p className="text-[13px] font-medium text-gray-300 mb-1">
        No suggestions yet
      </p>
      <p className="text-[12px] text-gray-600 max-w-[220px] leading-relaxed">
        Start working and I&apos;ll provide suggestions as I learn your workflow
      </p>
    </div>
  );
}
