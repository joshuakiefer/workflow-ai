// ============================================================
// WorkFlow AI — Model Registry
// Single source of truth for Anthropic model IDs, display names,
// pricing, and capabilities. Replaces the fragile substring-
// matching approach previously used in claude-api.ts.
// ============================================================

// ---- Types --------------------------------------------------

/** Claude model family groupings */
export type ModelFamily = 'haiku' | 'sonnet' | 'opus';

/**
 * Full configuration record for an Anthropic Claude model.
 * All pricing figures are in USD per million tokens (per-MTok).
 */
export interface ModelConfig {
  /**
   * The exact model ID string to pass to the Anthropic API.
   * Do not use this field for display — use `displayName` instead.
   */
  id: string;

  /** Human-readable label for UI display */
  displayName: string;

  /** Capability tier the model belongs to */
  family: ModelFamily;

  /**
   * Input token price in USD per million tokens.
   * Multiply by (tokens / 1_000_000) to get USD cost.
   */
  inputCostPerMTok: number;

  /**
   * Output token price in USD per million tokens.
   * Multiply by (tokens / 1_000_000) to get USD cost.
   */
  outputCostPerMTok: number;

  /** Maximum context window in tokens */
  contextWindow: number;

  /** Maximum number of output tokens the model can generate per request */
  maxOutputTokens: number;

  /** Whether the model accepts image (vision) inputs */
  supportsVision: boolean;
}

// ---- Registry -----------------------------------------------

/**
 * Explicit registry of supported Anthropic Claude models.
 *
 * Pricing as of 2026-03 (USD per million tokens):
 * - Haiku 4.5  : $1 input  / $5 output
 * - Sonnet 4.5 : $3 input  / $15 output
 * - Opus 4     : $15 input / $75 output
 *
 * Update this registry (and only this file) when Anthropic releases
 * new models or changes pricing. Downstream code reads from here
 * rather than hardcoding values inline.
 */
const MODEL_REGISTRY_MAP: Record<string, ModelConfig> = {
  'claude-haiku-4-5-20250315': {
    id: 'claude-haiku-4-5-20250315',
    displayName: 'Claude Haiku 4.5',
    family: 'haiku',
    inputCostPerMTok: 1,
    outputCostPerMTok: 5,
    contextWindow: 200_000,
    maxOutputTokens: 8192,
    supportsVision: true,
  },

  'claude-sonnet-4-5-20250514': {
    id: 'claude-sonnet-4-5-20250514',
    displayName: 'Claude Sonnet 4.5',
    family: 'sonnet',
    inputCostPerMTok: 3,
    outputCostPerMTok: 15,
    contextWindow: 200_000,
    maxOutputTokens: 8192,
    supportsVision: true,
  },

  'claude-opus-4-20250514': {
    id: 'claude-opus-4-20250514',
    displayName: 'Claude Opus 4',
    family: 'opus',
    inputCostPerMTok: 15,
    outputCostPerMTok: 75,
    contextWindow: 200_000,
    maxOutputTokens: 4096,
    supportsVision: true,
  },
};

// ---- Default Model ------------------------------------------

/**
 * The model used when no explicit model is specified.
 * Haiku 4.5 is chosen for its low cost and fast response time —
 * ideal for the high-frequency capture loop.
 */
export const DEFAULT_MODEL = 'claude-haiku-4-5-20250315' as const;

// ---- Helpers ------------------------------------------------

/**
 * Returns the `ModelConfig` for the given model ID.
 *
 * @throws {Error} If `modelId` is not in the registry.
 */
export function getModelConfig(modelId: string): ModelConfig {
  const config = MODEL_REGISTRY_MAP[modelId];
  if (!config) {
    const known = Object.keys(MODEL_REGISTRY_MAP).join(', ');
    throw new Error(
      `Unknown model ID: "${modelId}". Known models: ${known}`,
    );
  }
  return config;
}

/**
 * Returns `true` if `modelId` is present in the registry.
 */
export function isValidModel(modelId: string): boolean {
  return Object.prototype.hasOwnProperty.call(MODEL_REGISTRY_MAP, modelId);
}

/**
 * Calculates the estimated USD cost for a single API call.
 *
 * @param modelId      Exact model ID string
 * @param inputTokens  Number of input (prompt) tokens consumed
 * @param outputTokens Number of output (completion) tokens generated
 * @returns            Estimated cost in USD
 * @throws             If `modelId` is not registered
 */
export function estimateApiCost(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const config = getModelConfig(modelId);
  return (
    (inputTokens * config.inputCostPerMTok +
      outputTokens * config.outputCostPerMTok) /
    1_000_000
  );
}

/**
 * Returns all registered models sorted by ascending input cost
 * (cheapest first), making it easy to build a sorted model picker.
 */
export function getAvailableModels(): ModelConfig[] {
  return Object.values(MODEL_REGISTRY_MAP).sort(
    (a, b) => a.inputCostPerMTok - b.inputCostPerMTok,
  );
}
