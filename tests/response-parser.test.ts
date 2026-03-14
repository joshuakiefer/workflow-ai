// ============================================================
// response-parser.test.ts — Claude response parsing tests
// Tests parseAnalysisResponse edge cases and happy paths.
// ============================================================

import { describe, it, expect } from 'vitest';
import { parseAnalysisResponse } from '../src/main/response-parser';
import type { AppCategory, AnalysisResult } from '../src/shared/types';

// ---- Valid response fixture ----------------------------------

function validJsonResponse(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    currentActivity: 'User is editing a spreadsheet',
    appContext: {
      category: 'excel',
      specificApp: 'Microsoft Excel 365',
      screenDetails: 'Large table with financial data visible',
    },
    suggestions: [
      {
        type: 'formula',
        title: 'Use XLOOKUP for this lookup',
        description: 'Replace your nested IF with XLOOKUP for cleaner logic.',
        copyContent: '=XLOOKUP(A2,Sheet2!A:A,Sheet2!B:B)',
        confidence: 0.9,
        appCategory: 'excel',
      },
    ],
    rawAnalysis: 'The user has a financial model open in Excel.',
    ...overrides,
  });
}

// ---- Happy path tests ----------------------------------------

describe('parseAnalysisResponse — valid JSON', () => {
  it('parses currentActivity correctly', () => {
    const result = parseAnalysisResponse(validJsonResponse(), 'excel');
    expect(result.currentActivity).toBe('User is editing a spreadsheet');
  });

  it('parses appContext correctly', () => {
    const result = parseAnalysisResponse(validJsonResponse(), 'excel');
    expect(result.appContext.category).toBe('excel');
    expect(result.appContext.specificApp).toBe('Microsoft Excel 365');
    expect(result.appContext.screenDetails).toBe('Large table with financial data visible');
  });

  it('parses suggestions array correctly', () => {
    const result = parseAnalysisResponse(validJsonResponse(), 'excel');
    expect(result.suggestions).toHaveLength(1);
    expect(result.suggestions[0]!.type).toBe('formula');
    expect(result.suggestions[0]!.title).toBe('Use XLOOKUP for this lookup');
    expect(result.suggestions[0]!.confidence).toBe(0.9);
  });

  it('parses copyContent in suggestions', () => {
    const result = parseAnalysisResponse(validJsonResponse(), 'excel');
    expect(result.suggestions[0]!.copyContent).toBe('=XLOOKUP(A2,Sheet2!A:A,Sheet2!B:B)');
  });

  it('parses rawAnalysis correctly', () => {
    const result = parseAnalysisResponse(validJsonResponse(), 'excel');
    expect(result.rawAnalysis).toBe('The user has a financial model open in Excel.');
  });

  it('parses multiple suggestions', () => {
    const json = validJsonResponse({
      suggestions: [
        { type: 'tip', title: 'Tip 1', description: 'Desc 1', confidence: 0.8, appCategory: 'excel' },
        { type: 'shortcut', title: 'Shortcut 1', description: 'Desc 2', confidence: 0.7, appCategory: 'excel' },
        { type: 'error', title: 'Error 1', description: 'Desc 3', confidence: 0.95, appCategory: 'excel' },
      ],
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions).toHaveLength(3);
  });
});

// ---- Markdown code fence handling ----------------------------

describe('parseAnalysisResponse — markdown code fences', () => {
  it('handles ```json ... ``` wrapping', () => {
    const wrapped = '```json\n' + validJsonResponse() + '\n```';
    const result = parseAnalysisResponse(wrapped, 'excel');
    expect(result.currentActivity).toBe('User is editing a spreadsheet');
    expect(result.suggestions).toHaveLength(1);
  });

  it('handles ``` ... ``` (no language tag) wrapping', () => {
    const wrapped = '```\n' + validJsonResponse() + '\n```';
    const result = parseAnalysisResponse(wrapped, 'excel');
    expect(result.currentActivity).toBe('User is editing a spreadsheet');
  });

  it('handles extra whitespace between fence tag and content', () => {
    // Regex strips optional whitespace after the opening ``` tag
    // (e.g. "```json  \n" is handled, but leading spaces before ``` are not)
    const wrapped = '```json  \n' + validJsonResponse() + '\n```';
    const result = parseAnalysisResponse(wrapped, 'excel');
    expect(result.suggestions).toHaveLength(1);
  });
});

// ---- Malformed JSON fallback ---------------------------------

describe('parseAnalysisResponse — malformed JSON fallback', () => {
  it('returns empty suggestions on malformed JSON', () => {
    const result = parseAnalysisResponse('this is not json at all', 'excel');
    expect(result.suggestions).toHaveLength(0);
  });

  it('preserves rawText in rawAnalysis on parse failure', () => {
    const badInput = 'totally broken { json';
    const result = parseAnalysisResponse(badInput, 'excel');
    expect(result.rawAnalysis).toBe(badInput);
  });

  it('returns the passed appCategory in appContext on failure', () => {
    const result = parseAnalysisResponse('{}bad', 'quickbooks');
    expect(result.appContext.category).toBe('quickbooks');
  });

  it('returns a safe currentActivity message on failure', () => {
    const result = parseAnalysisResponse('???', 'excel');
    expect(typeof result.currentActivity).toBe('string');
    expect(result.currentActivity.length).toBeGreaterThan(0);
  });

  it('returns a safe screenDetails message on failure', () => {
    const result = parseAnalysisResponse('bad json', 'excel');
    expect(typeof result.appContext.screenDetails).toBe('string');
  });
});

// ---- Empty string input --------------------------------------

describe('parseAnalysisResponse — empty string', () => {
  it('returns a safe fallback for an empty string', () => {
    const result = parseAnalysisResponse('', 'browser');
    expect(result.suggestions).toHaveLength(0);
    expect(result.appContext.category).toBe('browser');
    expect(typeof result.currentActivity).toBe('string');
  });
});

// ---- Missing fields / safe defaults --------------------------

describe('parseAnalysisResponse — missing fields get safe defaults', () => {
  it('uses "User is working" when currentActivity is missing', () => {
    const json = JSON.stringify({
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [],
      rawAnalysis: 'some text',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.currentActivity).toBe('User is working');
  });

  it('uses fallback appCategory when suggestion appCategory is missing', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'Tip', description: 'Desc', confidence: 0.5 },
        // no appCategory field
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.appCategory).toBe('excel');
  });

  it('defaults type to "tip" when type is missing from suggestion', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { title: 'No type', description: 'Desc', confidence: 0.5, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.type).toBe('tip');
  });

  it('defaults title to "Suggestion" when title is missing', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', description: 'Desc', confidence: 0.5, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.title).toBe('Suggestion');
  });

  it('uses empty string for specificApp when missing', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', screenDetails: 'details' },
      suggestions: [],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.appContext.specificApp).toBe('');
  });

  it('falls back to rawText in rawAnalysis when rawAnalysis field is missing', () => {
    const rawText = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [],
      // no rawAnalysis key
    });
    const result = parseAnalysisResponse(rawText, 'excel');
    expect(result.rawAnalysis).toBe(rawText);
  });

  it('defaults missing confidence to 0.5', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', appCategory: 'excel' },
        // no confidence field
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(0.5);
  });
});

// ---- Confidence clamping -------------------------------------

describe('parseAnalysisResponse — confidence clamped to [0, 1]', () => {
  it('clamps confidence > 1 down to 1', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', confidence: 1.5, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(1);
  });

  it('clamps confidence < 0 up to 0', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', confidence: -0.5, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(0);
  });

  it('does not alter confidence within [0, 1]', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', confidence: 0.75, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(0.75);
  });

  it('accepts confidence exactly 0', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', confidence: 0, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(0);
  });

  it('accepts confidence exactly 1', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: [
        { type: 'tip', title: 'T', description: 'D', confidence: 1, appCategory: 'excel' },
      ],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions[0]!.confidence).toBe(1);
  });
});

// ---- Extremely long input ------------------------------------

describe('parseAnalysisResponse — extremely long input', () => {
  it('does not crash on 1 MB of garbage text', () => {
    const longGarbage = 'x'.repeat(1_000_000);
    expect(() => parseAnalysisResponse(longGarbage, 'unknown')).not.toThrow();
  });

  it('returns a safe fallback for extremely long garbage', () => {
    const longGarbage = 'y'.repeat(500_000);
    const result = parseAnalysisResponse(longGarbage, 'unknown');
    expect(result.suggestions).toHaveLength(0);
    expect(result.appContext.category).toBe('unknown');
  });

  it('does not crash on a huge but valid JSON payload', () => {
    const manySuggestions = Array.from({ length: 1000 }, (_, i) => ({
      type: 'tip',
      title: `Suggestion ${i}`,
      description: 'A'.repeat(500),
      confidence: 0.5,
      appCategory: 'excel',
    }));
    const json = JSON.stringify({
      currentActivity: 'Working',
      appContext: { category: 'excel', specificApp: '', screenDetails: '' },
      suggestions: manySuggestions,
      rawAnalysis: 'B'.repeat(10_000),
    });
    const result = parseAnalysisResponse(json, 'excel');
    expect(result.suggestions).toHaveLength(1000);
  });
});

// ---- Category passthrough ------------------------------------

describe('parseAnalysisResponse — appCategory fallback', () => {
  it('uses appCategory param when parsed category is missing', () => {
    const json = JSON.stringify({
      currentActivity: 'working',
      // no appContext
      suggestions: [],
      rawAnalysis: '',
    });
    const result = parseAnalysisResponse(json, 'quickbooks');
    expect(result.appContext.category).toBe('quickbooks');
  });
});
