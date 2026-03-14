// ============================================================
// WorkFlow AI — Response Parser (extracted for testability)
// Parses Claude's JSON response into a typed AnalysisResult.
// ============================================================

import type { AnalysisResult, AppCategory, Suggestion } from '../shared/types';

/**
 * Parses Claude's JSON response into a typed AnalysisResult.
 * Provides safe fallbacks if the response is malformed.
 */
export function parseAnalysisResponse(
  rawText: string,
  appCategory: AppCategory,
): AnalysisResult {
  try {
    // Strip markdown code fences if Claude wrapped it
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned) as Partial<{
      currentActivity: string;
      appContext: {
        category: string;
        specificApp: string;
        screenDetails: string;
      };
      suggestions: Array<Omit<Suggestion, 'id' | 'createdAt' | 'feedback' | 'dismissed'>>;
      rawAnalysis: string;
    }>;

    return {
      currentActivity: parsed.currentActivity ?? 'User is working',
      appContext: {
        category: (parsed.appContext?.category as AppCategory) ?? appCategory,
        specificApp: parsed.appContext?.specificApp ?? '',
        screenDetails: parsed.appContext?.screenDetails ?? '',
      },
      suggestions: (parsed.suggestions ?? []).map((s) => ({
        type: s.type ?? 'tip',
        title: s.title ?? 'Suggestion',
        description: s.description ?? '',
        copyContent: s.copyContent ?? undefined,
        confidence: Math.min(1, Math.max(0, s.confidence ?? 0.5)),
        appCategory: (s.appCategory as AppCategory) ?? appCategory,
      })),
      rawAnalysis: parsed.rawAnalysis ?? rawText,
    };
  } catch (err) {
    console.error('[ResponseParser] Failed to parse analysis response:', err);
    console.error('[ResponseParser] Raw response:', rawText.slice(0, 500));

    // Return a minimal valid result
    return {
      currentActivity: 'Screen analysis in progress',
      appContext: {
        category: appCategory,
        specificApp: '',
        screenDetails: 'Unable to parse screen details',
      },
      suggestions: [],
      rawAnalysis: rawText,
    };
  }
}
