// ============================================================
// WorkFlow AI — Claude API Integration
// Wraps @anthropic-ai/sdk to provide vision analysis and
// streaming chat, with context-aware prompts per app category.
// ============================================================

import Anthropic from '@anthropic-ai/sdk';
import type {
  AnalysisResult,
  CaptureMetadata,
  ChatMessage,
} from '../shared/types';
import { createLogger } from '../shared/logger';
import { estimateApiCost, DEFAULT_MODEL } from '../shared/models';
import { getCredentialStore } from './credential-store';
import { buildSystemPrompt, RESPONSE_SCHEMA } from './prompt-builder';
import { parseAnalysisResponse } from './response-parser';

const log = createLogger('ClaudeAPI');

// ---- Usage Tracking ------------------------------------------

export interface ApiUsageStats {
  totalCalls: number;
  inputTokens: number;
  outputTokens: number;
  /** Estimated USD cost for this session */
  estimatedCost: number;
}

const sessionStats: ApiUsageStats = {
  totalCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
  estimatedCost: 0,
};

function recordUsage(model: string, inputTok: number, outputTok: number): void {
  sessionStats.totalCalls++;
  sessionStats.inputTokens += inputTok;
  sessionStats.outputTokens += outputTok;
  try {
    sessionStats.estimatedCost += estimateApiCost(model, inputTok, outputTok);
  } catch {
    // Unknown model — fall back to Sonnet-class pricing estimate
    sessionStats.estimatedCost += (inputTok * 3 + outputTok * 15) / 1_000_000;
  }
}

export function getUsageStats(): Readonly<ApiUsageStats> {
  return { ...sessionStats };
}

export function resetUsageStats(): void {
  sessionStats.totalCalls = 0;
  sessionStats.inputTokens = 0;
  sessionStats.outputTokens = 0;
  sessionStats.estimatedCost = 0;
}

// ---- Client Factory ------------------------------------------

function getClient(): Anthropic {
  const store = getCredentialStore();
  const apiKey = store.getApiKey();
  if (!apiKey) {
    throw new Error('Anthropic API key is not configured. Please add your API key in Settings.');
  }
  return new Anthropic({ apiKey });
}

// ---- Exponential Backoff Retry ------------------------------

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1000,
): Promise<T> {
  let lastError: Error = new Error('Unknown error');
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry on auth or permanent errors
      if (
        lastError.message.includes('401') ||
        lastError.message.includes('invalid_api_key') ||
        lastError.message.includes('permission')
      ) {
        throw lastError;
      }

      if (attempt < maxAttempts - 1) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        log.warn(`Attempt ${attempt + 1} failed, retrying in ${delay}ms: ${lastError.message}`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}

// ---- analyzeScreenshot ---------------------------------------

/**
 * Sends a screenshot to Claude for analysis.
 * Returns a structured AnalysisResult with suggestions.
 */
export async function analyzeScreenshot(
  imageBase64: string,
  metadata: CaptureMetadata,
  recentContext: string[],
  model: string = DEFAULT_MODEL,
): Promise<AnalysisResult> {
  const client = getClient();
  const systemPrompt = buildSystemPrompt(metadata.appCategory);

  const contextBlock =
    recentContext.length > 0
      ? `\n\nRECENT CONTEXT (last ${recentContext.length} analyses):\n${recentContext.slice(-3).join('\n---\n')}`
      : '';

  const userMessage = `Analyse this screenshot taken at ${metadata.timestamp}.
Active application: ${metadata.activeApp} (category: ${metadata.appCategory})
Window title: ${metadata.windowTitle || '(unknown)'}
Screen dimensions: ${metadata.width}×${metadata.height}
${contextBlock}

Return ONLY a JSON object matching this schema — no markdown, no commentary:
${RESPONSE_SCHEMA}`;

  return withRetry(async () => {
    const response = await client.messages.create({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: imageBase64,
              },
            },
            { type: 'text', text: userMessage },
          ],
        },
      ],
    });

    recordUsage(
      model,
      response.usage.input_tokens,
      response.usage.output_tokens,
    );

    const rawText =
      response.content[0]?.type === 'text' ? response.content[0].text : '';

    return parseAnalysisResponse(rawText, metadata.appCategory);
  });
}

// ---- chatWithContext -----------------------------------------

/**
 * Streams a chat response from Claude with screen context.
 * Yields text chunks as they arrive.
 */
export async function* chatWithContext(
  userMessage: string,
  screenContext: string,
  chatHistory: ChatMessage[],
  model: string = DEFAULT_MODEL,
): AsyncGenerator<string> {
  const client = getClient();

  const systemPrompt = `You are WorkFlow AI, an expert productivity assistant for accounting and financial professionals.
You have access to recent screen context from the user's computer.
Be concise, specific, and directly actionable.
If the question relates to the screen context, reference it explicitly.`;

  const contextMessage = screenContext
    ? `[Current screen context: ${screenContext}]\n\n${userMessage}`
    : userMessage;

  // Build conversation history for Claude (last 10 messages to stay within context)
  const history: Anthropic.MessageParam[] = chatHistory
    .slice(-10)
    .map((msg) => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    }));

  // Append the new user message
  history.push({ role: 'user', content: contextMessage });

  let inputTokens = 0;
  let outputTokens = 0;

  try {
    const stream = client.messages.stream({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: history,
    });

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
      } else if (event.type === 'message_delta' && event.usage) {
        outputTokens = event.usage.output_tokens;
      } else if (event.type === 'message_start' && event.message.usage) {
        inputTokens = event.message.usage.input_tokens;
      }
    }
  } finally {
    recordUsage(model, inputTokens, outputTokens);
  }
}

// ---- testApiKey ---------------------------------------------

/**
 * Validates an API key by making a minimal API call.
 * Returns true if the key is valid, false otherwise.
 */
export async function testApiKey(key: string): Promise<boolean> {
  try {
    const client = new Anthropic({ apiKey: key });
    await client.messages.create({
      model: DEFAULT_MODEL,
      max_tokens: 5,
      messages: [{ role: 'user', content: 'hi' }],
    });
    return true;
  } catch (err) {
    log.warn(`API key test failed: ${err}`);
    return false;
  }
}

// ---- API Key Management (delegates to CredentialStore) ------

export function saveApiKey(key: string): void {
  getCredentialStore().setApiKey(key);
  log.info('API key saved');
}

export function getApiKeyConfigured(): boolean {
  return getCredentialStore().hasApiKey();
}

export function clearApiKey(): void {
  getCredentialStore().clearApiKey();
  log.info('API key cleared');
}
