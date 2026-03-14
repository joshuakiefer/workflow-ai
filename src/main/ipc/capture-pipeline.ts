// ============================================================
// WorkFlow AI — Capture → Analysis Pipeline
// Subscribes to capture engine events, runs Claude analysis,
// persists suggestions, and broadcasts results to the renderer.
// ============================================================

import { v4 as uuidv4 } from 'uuid';
import { IPC_CHANNELS, type Suggestion } from '../../shared/types';
import { onCapture, onCaptureError } from '../capture-engine';
import {
  analyzeScreenshot,
  getApiKeyConfigured,
  getUsageStats,
} from '../claude-api';
import {
  saveSuggestion,
  saveSessionData,
  getCurrentSession,
  getSettings,
} from '../database';
import { sendToRenderer, getRecentContext } from './index';

/** Maximum number of analysis strings kept in the rolling context window */
const MAX_CONTEXT = 5;

/**
 * Wires up the capture engine event listeners that drive the
 * screenshot → Claude analysis → suggestion persistence pipeline.
 * Must be called once during IPC setup.
 */
export function setupCaptureAnalysisPipeline(): void {
  // When a new frame arrives, send the metadata to the renderer and
  // kick off Claude analysis
  onCapture(async (frame) => {
    // Notify renderer of the new capture event (metadata only — no raw image)
    sendToRenderer(IPC_CHANNELS.CAPTURE_NEW, frame.metadata);

    // Detect active app and send to renderer
    sendToRenderer(IPC_CHANNELS.APP_DETECTED, {
      name: frame.metadata.activeApp,
      category: frame.metadata.appCategory,
      windowTitle: frame.metadata.windowTitle,
    });

    try {
      const settings = getSettings();

      // Check API key before proceeding
      if (!getApiKeyConfigured()) {
        console.warn('[IpcHandlers] Skipping analysis — API key not configured');
        return;
      }

      const recentContext = getRecentContext();

      const result = await analyzeScreenshot(
        frame.imageBase64,
        frame.metadata,
        recentContext,
        settings.claudeModel,
      );

      // Update rolling context for future analyses
      if (result.rawAnalysis) {
        recentContext.push(result.rawAnalysis);
        if (recentContext.length > MAX_CONTEXT) {
          recentContext.shift();
        }
      }

      // Send analysis result to renderer
      sendToRenderer(IPC_CHANNELS.CAPTURE_ANALYSIS_RESULT, result);

      // Persist and broadcast each suggestion
      const session = getCurrentSession();
      for (const rawSuggestion of result.suggestions) {
        const suggestion: Suggestion = {
          ...rawSuggestion,
          id: uuidv4(),
          createdAt: new Date().toISOString(),
          feedback: null,
          dismissed: false,
        };

        saveSuggestion(suggestion);
        sendToRenderer(IPC_CHANNELS.SUGGESTION_NEW, suggestion);
        session.suggestionsGenerated++;
      }

      // Update session stats
      const usage = getUsageStats();
      session.apiCallCount = usage.totalCalls;
      session.estimatedCost = usage.estimatedCost;
      saveSessionData(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[IpcHandlers] Analysis pipeline error:', message);
      sendToRenderer(IPC_CHANNELS.CAPTURE_ERROR, message);
    }
  });

  // Forward capture errors to renderer
  onCaptureError((message) => {
    sendToRenderer(IPC_CHANNELS.CAPTURE_ERROR, message);
  });
}
