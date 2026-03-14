// ============================================================
// model-registry.test.ts — Model registry tests
// Tests getModelConfig, estimateApiCost, getAvailableModels,
// isValidModel, and DEFAULT_MODEL.
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  getModelConfig,
  estimateApiCost,
  getAvailableModels,
  isValidModel,
  DEFAULT_MODEL,
} from '../src/shared/models';

// ---- Known model IDs for convenience -----------------------

const HAIKU_ID = 'claude-haiku-4-5-20250315';
const SONNET_ID = 'claude-sonnet-4-5-20250514';
const OPUS_ID = 'claude-opus-4-20250514';

// ---- DEFAULT_MODEL ------------------------------------------

describe('DEFAULT_MODEL', () => {
  it('is a non-empty string', () => {
    expect(typeof DEFAULT_MODEL).toBe('string');
    expect(DEFAULT_MODEL.length).toBeGreaterThan(0);
  });

  it('is a valid, registered model', () => {
    expect(isValidModel(DEFAULT_MODEL)).toBe(true);
  });

  it('can be looked up via getModelConfig without throwing', () => {
    expect(() => getModelConfig(DEFAULT_MODEL)).not.toThrow();
  });
});

// ---- getModelConfig -----------------------------------------

describe('getModelConfig — known models', () => {
  it('returns config for Haiku', () => {
    const config = getModelConfig(HAIKU_ID);
    expect(config.id).toBe(HAIKU_ID);
    expect(typeof config.displayName).toBe('string');
    expect(config.inputCostPerMTok).toBeGreaterThan(0);
    expect(config.outputCostPerMTok).toBeGreaterThan(0);
    expect(config.contextWindow).toBeGreaterThan(0);
  });

  it('returns config for Sonnet', () => {
    const config = getModelConfig(SONNET_ID);
    expect(config.id).toBe(SONNET_ID);
    expect(config.inputCostPerMTok).toBeGreaterThan(0);
  });

  it('returns config for Opus', () => {
    const config = getModelConfig(OPUS_ID);
    expect(config.id).toBe(OPUS_ID);
    expect(config.inputCostPerMTok).toBeGreaterThan(0);
  });

  it('Opus is more expensive per input token than Haiku', () => {
    const haiku = getModelConfig(HAIKU_ID);
    const opus = getModelConfig(OPUS_ID);
    expect(opus.inputCostPerMTok).toBeGreaterThan(haiku.inputCostPerMTok);
  });

  it('Opus is more expensive per output token than Sonnet', () => {
    const sonnet = getModelConfig(SONNET_ID);
    const opus = getModelConfig(OPUS_ID);
    expect(opus.outputCostPerMTok).toBeGreaterThan(sonnet.outputCostPerMTok);
  });

  it('output cost is greater than or equal to input cost for all models', () => {
    for (const model of getAvailableModels()) {
      expect(model.outputCostPerMTok).toBeGreaterThanOrEqual(model.inputCostPerMTok);
    }
  });
});

describe('getModelConfig — unknown model throws', () => {
  it('throws for an unknown model ID', () => {
    expect(() => getModelConfig('claude-does-not-exist')).toThrow();
  });

  it('throws for an empty string', () => {
    expect(() => getModelConfig('')).toThrow();
  });

  it('throws for a partial match (case sensitive)', () => {
    expect(() => getModelConfig('claude-haiku')).toThrow();
  });

  it('error message mentions the unknown model ID', () => {
    const unknownId = 'mystery-model-9999';
    expect(() => getModelConfig(unknownId)).toThrowError(unknownId);
  });
});

// ---- estimateApiCost ----------------------------------------

describe('estimateApiCost', () => {
  it('returns 0 for 0 input and 0 output tokens', () => {
    const cost = estimateApiCost(HAIKU_ID, 0, 0);
    expect(cost).toBe(0);
  });

  it('calculates correctly for 1M input tokens on Haiku', () => {
    // Haiku input = $1.00 per million tokens
    const cost = estimateApiCost(HAIKU_ID, 1_000_000, 0);
    const haikuConfig = getModelConfig(HAIKU_ID);
    expect(cost).toBeCloseTo(haikuConfig.inputCostPerMTok, 6);
  });

  it('calculates correctly for 1M output tokens on Haiku', () => {
    const haikuConfig = getModelConfig(HAIKU_ID);
    const cost = estimateApiCost(HAIKU_ID, 0, 1_000_000);
    expect(cost).toBeCloseTo(haikuConfig.outputCostPerMTok, 6);
  });

  it('sums input and output costs correctly', () => {
    const haikuConfig = getModelConfig(HAIKU_ID);
    const cost = estimateApiCost(HAIKU_ID, 1_000_000, 1_000_000);
    const expected = haikuConfig.inputCostPerMTok + haikuConfig.outputCostPerMTok;
    expect(cost).toBeCloseTo(expected, 6);
  });

  it('scales linearly with token count', () => {
    const cost1M = estimateApiCost(SONNET_ID, 1_000_000, 0);
    const cost2M = estimateApiCost(SONNET_ID, 2_000_000, 0);
    expect(cost2M).toBeCloseTo(cost1M * 2, 10);
  });

  it('a typical screen analysis (small tokens) costs less than $0.01', () => {
    // Typical analysis: ~2000 input tokens, ~500 output tokens
    const cost = estimateApiCost(HAIKU_ID, 2000, 500);
    expect(cost).toBeLessThan(0.01);
  });

  it('Opus costs more than Haiku for the same token counts', () => {
    const haikuCost = estimateApiCost(HAIKU_ID, 100_000, 50_000);
    const opusCost = estimateApiCost(OPUS_ID, 100_000, 50_000);
    expect(opusCost).toBeGreaterThan(haikuCost);
  });

  it('throws for unknown model ID', () => {
    expect(() => estimateApiCost('unknown-model', 1000, 500)).toThrow();
  });

  it('returns a non-negative number for valid inputs', () => {
    const cost = estimateApiCost(SONNET_ID, 500, 250);
    expect(cost).toBeGreaterThanOrEqual(0);
  });
});

// ---- getAvailableModels -------------------------------------

describe('getAvailableModels', () => {
  it('returns an array', () => {
    const models = getAvailableModels();
    expect(Array.isArray(models)).toBe(true);
  });

  it('returns at least one model', () => {
    const models = getAvailableModels();
    expect(models.length).toBeGreaterThan(0);
  });

  it('returns models sorted by input cost ascending', () => {
    const models = getAvailableModels();
    for (let i = 1; i < models.length; i++) {
      expect(models[i]!.inputCostPerMTok).toBeGreaterThanOrEqual(
        models[i - 1]!.inputCostPerMTok,
      );
    }
  });

  it('every returned model has a non-empty id', () => {
    for (const model of getAvailableModels()) {
      expect(model.id.length).toBeGreaterThan(0);
    }
  });

  it('every returned model has a non-empty displayName', () => {
    for (const model of getAvailableModels()) {
      expect(model.displayName.length).toBeGreaterThan(0);
    }
  });

  it('every returned model has a positive context window', () => {
    for (const model of getAvailableModels()) {
      expect(model.contextWindow).toBeGreaterThan(0);
    }
  });

  it('does not mutate the registry on subsequent calls', () => {
    const first = getAvailableModels();
    const second = getAvailableModels();
    expect(first).toEqual(second);
  });

  it('includes all three known models', () => {
    const ids = getAvailableModels().map((m) => m.id);
    expect(ids).toContain(HAIKU_ID);
    expect(ids).toContain(SONNET_ID);
    expect(ids).toContain(OPUS_ID);
  });
});

// ---- isValidModel -------------------------------------------

describe('isValidModel', () => {
  it('returns true for Haiku', () => {
    expect(isValidModel(HAIKU_ID)).toBe(true);
  });

  it('returns true for Sonnet', () => {
    expect(isValidModel(SONNET_ID)).toBe(true);
  });

  it('returns true for Opus', () => {
    expect(isValidModel(OPUS_ID)).toBe(true);
  });

  it('returns false for an unknown model', () => {
    expect(isValidModel('gpt-4o')).toBe(false);
  });

  it('returns false for an empty string', () => {
    expect(isValidModel('')).toBe(false);
  });

  it('returns false for a partial model name', () => {
    expect(isValidModel('haiku')).toBe(false);
  });

  it('is case-sensitive', () => {
    expect(isValidModel(HAIKU_ID.toUpperCase())).toBe(false);
  });
});
