// ============================================================
// prompt-builder.test.ts — Prompt construction tests
// Tests buildSystemPrompt for each AppCategory.
// ============================================================

import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, RESPONSE_SCHEMA } from '../src/main/prompt-builder';
import type { AppCategory } from '../src/shared/types';

const ALL_CATEGORIES: AppCategory[] = [
  'excel',
  'quickbooks',
  'google-sheets',
  'browser',
  'word',
  'powerpoint',
  'pdf-viewer',
  'email',
  'unknown',
];

// ---- Base instructions ----------------------------------------

describe('buildSystemPrompt — base instructions', () => {
  it('includes the WorkFlow AI identity in every prompt', () => {
    for (const category of ALL_CATEGORIES) {
      const prompt = buildSystemPrompt(category);
      expect(prompt).toContain('WorkFlow AI');
    }
  });

  it('includes the JSON-only instruction in every prompt', () => {
    for (const category of ALL_CATEGORIES) {
      const prompt = buildSystemPrompt(category);
      expect(prompt).toContain('valid JSON');
    }
  });

  it('includes the confidence score rule in every prompt', () => {
    for (const category of ALL_CATEGORIES) {
      const prompt = buildSystemPrompt(category);
      expect(prompt).toContain('Confidence scores');
    }
  });

  it('returns a non-empty string for every category', () => {
    for (const category of ALL_CATEGORIES) {
      const prompt = buildSystemPrompt(category);
      expect(prompt.length).toBeGreaterThan(100);
    }
  });
});

// ---- Category differentiation --------------------------------

describe('buildSystemPrompt — each category produces a unique prompt', () => {
  it('all categories produce distinct prompts', () => {
    const prompts = ALL_CATEGORIES.map((c) => buildSystemPrompt(c));
    const unique = new Set(prompts);
    expect(unique.size).toBe(ALL_CATEGORIES.length);
  });
});

// ---- Excel ---------------------------------------------------

describe('buildSystemPrompt — excel category', () => {
  it('mentions "formula"', () => {
    const prompt = buildSystemPrompt('excel');
    expect(prompt.toLowerCase()).toContain('formula');
  });

  it('mentions "pivot" (for pivot tables)', () => {
    const prompt = buildSystemPrompt('excel');
    expect(prompt.toLowerCase()).toContain('pivot');
  });

  it('mentions XLOOKUP specifically', () => {
    const prompt = buildSystemPrompt('excel');
    expect(prompt).toContain('XLOOKUP');
  });

  it('mentions data validation', () => {
    const prompt = buildSystemPrompt('excel');
    expect(prompt.toLowerCase()).toContain('data validation');
  });
});

// ---- QuickBooks ----------------------------------------------

describe('buildSystemPrompt — quickbooks category', () => {
  it('mentions "categoris" (categorisation)', () => {
    const prompt = buildSystemPrompt('quickbooks');
    expect(prompt.toLowerCase()).toContain('categoris');
  });

  it('mentions "reconciliation"', () => {
    const prompt = buildSystemPrompt('quickbooks');
    expect(prompt.toLowerCase()).toContain('reconciliation');
  });

  it('mentions transaction-related content', () => {
    const prompt = buildSystemPrompt('quickbooks');
    expect(prompt.toLowerCase()).toContain('transaction');
  });

  it('mentions duplicate detection', () => {
    const prompt = buildSystemPrompt('quickbooks');
    expect(prompt.toLowerCase()).toContain('duplicate');
  });
});

// ---- Google Sheets -------------------------------------------

describe('buildSystemPrompt — google-sheets category', () => {
  it('mentions QUERY function', () => {
    const prompt = buildSystemPrompt('google-sheets');
    expect(prompt).toContain('QUERY');
  });

  it('mentions IMPORTRANGE', () => {
    const prompt = buildSystemPrompt('google-sheets');
    expect(prompt).toContain('IMPORTRANGE');
  });

  it('mentions collaboration', () => {
    const prompt = buildSystemPrompt('google-sheets');
    expect(prompt.toLowerCase()).toContain('collaboration');
  });
});

// ---- Browser -------------------------------------------------

describe('buildSystemPrompt — browser category', () => {
  it('mentions research efficiency', () => {
    const prompt = buildSystemPrompt('browser');
    expect(prompt.toLowerCase()).toContain('research');
  });

  it('mentions tab or window management', () => {
    const prompt = buildSystemPrompt('browser');
    expect(prompt.toLowerCase()).toMatch(/tab|window/);
  });
});

// ---- Word ----------------------------------------------------

describe('buildSystemPrompt — word category', () => {
  it('mentions document structure', () => {
    const prompt = buildSystemPrompt('word');
    expect(prompt.toLowerCase()).toContain('document');
  });

  it('mentions mail merge', () => {
    const prompt = buildSystemPrompt('word');
    expect(prompt.toLowerCase()).toContain('mail merge');
  });
});

// ---- PowerPoint ----------------------------------------------

describe('buildSystemPrompt — powerpoint category', () => {
  it('mentions slide structure or narrative', () => {
    const prompt = buildSystemPrompt('powerpoint');
    expect(prompt.toLowerCase()).toMatch(/slide|narrative/);
  });

  it('mentions speaker notes', () => {
    const prompt = buildSystemPrompt('powerpoint');
    expect(prompt.toLowerCase()).toContain('speaker notes');
  });
});

// ---- PDF Viewer ----------------------------------------------

describe('buildSystemPrompt — pdf-viewer category', () => {
  it('mentions data extraction', () => {
    const prompt = buildSystemPrompt('pdf-viewer');
    expect(prompt.toLowerCase()).toContain('extraction');
  });

  it('mentions tax forms or financial statements', () => {
    const prompt = buildSystemPrompt('pdf-viewer');
    expect(prompt.toLowerCase()).toMatch(/tax|financial/);
  });
});

// ---- Email ---------------------------------------------------

describe('buildSystemPrompt — email category', () => {
  it('mentions response drafting', () => {
    const prompt = buildSystemPrompt('email');
    expect(prompt.toLowerCase()).toContain('response drafting');
  });

  it('mentions follow-up', () => {
    const prompt = buildSystemPrompt('email');
    expect(prompt.toLowerCase()).toContain('follow-up');
  });
});

// ---- Unknown / fallback --------------------------------------

describe('buildSystemPrompt — unknown category (fallback)', () => {
  it('returns a valid prompt for "unknown"', () => {
    const prompt = buildSystemPrompt('unknown');
    expect(typeof prompt).toBe('string');
    expect(prompt.length).toBeGreaterThan(50);
  });

  it('unknown prompt mentions general productivity', () => {
    const prompt = buildSystemPrompt('unknown');
    expect(prompt.toLowerCase()).toContain('productivity');
  });

  it('unknown prompt still includes base instructions', () => {
    const prompt = buildSystemPrompt('unknown');
    expect(prompt).toContain('WorkFlow AI');
  });
});

// ---- RESPONSE_SCHEMA -----------------------------------------

describe('RESPONSE_SCHEMA', () => {
  it('is a non-empty string', () => {
    expect(typeof RESPONSE_SCHEMA).toBe('string');
    expect(RESPONSE_SCHEMA.length).toBeGreaterThan(0);
  });

  it('is valid JSON when wrapped in an outer object', () => {
    const wrapped = `{ "schema": ${RESPONSE_SCHEMA} }`;
    expect(() => JSON.parse(wrapped)).not.toThrow();
  });

  it('describes the suggestions array', () => {
    expect(RESPONSE_SCHEMA).toContain('suggestions');
  });

  it('includes confidence field', () => {
    expect(RESPONSE_SCHEMA).toContain('confidence');
  });

  it('includes currentActivity field', () => {
    expect(RESPONSE_SCHEMA).toContain('currentActivity');
  });

  it('includes appContext field', () => {
    expect(RESPONSE_SCHEMA).toContain('appContext');
  });

  it('includes rawAnalysis field', () => {
    expect(RESPONSE_SCHEMA).toContain('rawAnalysis');
  });
});
