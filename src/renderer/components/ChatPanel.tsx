// ============================================================
// WorkFlow AI — ChatPanel
// Chat interface with user/assistant message bubbles,
// streaming text effect, markdown rendering, and auto-scroll.
// ============================================================

import { useState, useRef, useEffect, useCallback } from 'react';
import type { ChatMessage } from '../../shared/types';
import MarkdownRenderer from './MarkdownRenderer';

interface ChatPanelProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingContent: string;
  onSend: (message: string) => Promise<void>;
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ChatPanel({
  messages,
  isStreaming,
  streamingContent,
  onSend,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ---- Auto-scroll on new messages / streaming ---------------
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  // ---- Auto-resize textarea ----------------------------------
  const adjustTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, []);

  const handleInput = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(e.target.value);
      adjustTextarea();
    },
    [adjustTextarea],
  );

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isSending || isStreaming) return;

    setInput('');
    setIsSending(true);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      await onSend(text);
    } finally {
      setIsSending(false);
    }
  }, [input, isSending, isStreaming, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void handleSend();
      }
    },
    [handleSend],
  );

  const isEmpty = messages.length === 0 && !isStreaming;

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-3">
        {isEmpty && <ChatEmptyState />}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Streaming assistant message */}
        {isStreaming && (
          <div className="flex flex-col gap-1">
            <div className="flex items-end gap-2 max-w-[90%]">
              <AssistantAvatar />
              <div className="glass-card rounded-2xl rounded-bl-sm px-3 py-2.5">
                {streamingContent ? (
                  <MarkdownRenderer content={streamingContent} />
                ) : (
                  <AnalyzingIndicator />
                )}
                {/* Blinking cursor at end of stream */}
                {streamingContent && (
                  <span
                    className="inline-block w-0.5 h-3.5 bg-brand ml-0.5 align-middle animate-pulse"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div className="shrink-0 px-3 pb-3">
        <div className="flex items-end gap-2 glass-card rounded-2xl px-3 py-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your workflow…"
            rows={1}
            className="
              flex-1 bg-transparent text-[13px] text-gray-200 placeholder-gray-600
              resize-none outline-none leading-relaxed
              scrollbar-thin min-h-[20px]
            "
            aria-label="Chat input"
            disabled={isSending}
          />
          <button
            onClick={() => void handleSend()}
            disabled={!input.trim() || isSending || isStreaming}
            className="
              shrink-0 w-7 h-7 flex items-center justify-center rounded-full
              transition-all duration-150
              disabled:opacity-30 disabled:cursor-not-allowed
              bg-brand hover:bg-blue-500 active:scale-95
            "
            aria-label="Send message"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2 6L10 6M10 6L7 3M10 6L7 9" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
        <p className="text-[10px] text-gray-700 text-center mt-1">
          Enter to send · Shift+Enter for newline
        </p>
      </div>
    </div>
  );
}

// ---- Sub-components ------------------------------------------

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex flex-col gap-0.5 ${isUser ? 'items-end' : 'items-start'}`}>
      <div className={`flex items-end gap-2 max-w-[90%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
        {!isUser && <AssistantAvatar />}
        <div
          className={`
            rounded-2xl px-3 py-2.5 text-[13px] leading-relaxed
            ${isUser
              ? 'bg-brand/80 text-white rounded-br-sm'
              : 'glass-card rounded-bl-sm'
            }
          `}
        >
          {isUser ? (
            <p>{message.content}</p>
          ) : (
            <MarkdownRenderer content={message.content} />
          )}
        </div>
      </div>
      <span className={`text-[10px] text-gray-700 px-1 ${isUser ? 'text-right' : 'text-left'}`}>
        {formatTime(message.timestamp)}
        {!isUser && message.hadScreenContext && (
          <span className="ml-1 text-brand/60" title="Based on screen context">· screen</span>
        )}
      </span>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <div className="shrink-0 w-6 h-6 rounded-full bg-brand/20 border border-brand/30 flex items-center justify-center mb-1">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <rect x="1" y="5" width="1.5" height="5" rx="0.75" fill="#5c7cfa" />
        <rect x="5.25" y="3" width="1.5" height="7" rx="0.75" fill="#5c7cfa" fillOpacity="0.8" />
        <rect x="9.5" y="6" width="1.5" height="4" rx="0.75" fill="#5c7cfa" fillOpacity="0.5" />
      </svg>
    </div>
  );
}

function AnalyzingIndicator() {
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1" aria-label="Analyzing your screen">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-brand/60 animate-bounce"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </div>
      <span className="text-[12px] text-gray-500">Analyzing your screen…</span>
    </div>
  );
}

function ChatEmptyState() {
  const suggestions = [
    'What formula should I use here?',
    'How can I automate this task?',
    "What's the best way to organize this data?",
  ];

  return (
    <div className="flex flex-col items-center gap-4 py-8 px-4">
      <div className="w-10 h-10 rounded-2xl bg-brand/10 border border-brand/20 flex items-center justify-center">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M9 2C5.134 2 2 5.134 2 9s3.134 7 7 7h0.5a.5.5 0 01.5.5v1.5l3-3-.01-.01A6.998 6.998 0 009 2z" stroke="#5c7cfa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          <circle cx="6.5" cy="9" r="1" fill="#5c7cfa" fillOpacity="0.6"/>
          <circle cx="9" cy="9" r="1" fill="#5c7cfa" fillOpacity="0.6"/>
          <circle cx="11.5" cy="9" r="1" fill="#5c7cfa" fillOpacity="0.6"/>
        </svg>
      </div>
      <div className="text-center">
        <p className="text-[13px] font-medium text-gray-300">Ask about your work</p>
        <p className="text-[12px] text-gray-600 mt-1">
          I can see your screen context and help you in real-time.
        </p>
      </div>
      <div className="w-full space-y-1.5">
        {suggestions.map((s) => (
          <div
            key={s}
            className="glass-card rounded-xl px-3 py-2 text-[12px] text-gray-500 cursor-default hover:text-gray-300 transition-colors"
          >
            "{s}"
          </div>
        ))}
      </div>
    </div>
  );
}
