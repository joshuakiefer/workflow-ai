// ============================================================
// WorkFlow AI — Suggestion IPC Handlers
// Handles: SUGGESTION_FEEDBACK, SUGGESTION_DISMISS,
//          SUGGESTION_GET_RECENT
// ============================================================

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/types';
import {
  updateSuggestionFeedback,
  dismissSuggestion,
  getRecentSuggestions,
  saveSessionData,
  getCurrentSession,
} from '../database';

/**
 * Registers all suggestion-related IPC handlers.
 * Covers feedback recording, dismissal, and recent suggestion retrieval.
 */
export function registerSuggestionHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.SUGGESTION_FEEDBACK,
    async (_event, id: string, feedback: 'helpful' | 'not-helpful') => {
      try {
        updateSuggestionFeedback(id, feedback);

        // Track accepted suggestions in session
        if (feedback === 'helpful') {
          const session = getCurrentSession();
          session.suggestionsAccepted++;
          saveSessionData(session);
        }

        return { success: true };
      } catch (err) {
        console.error('[IpcHandlers] SUGGESTION_FEEDBACK error:', err);
        return { success: false, error: String(err) };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SUGGESTION_DISMISS,
    async (_event, id: string) => {
      try {
        dismissSuggestion(id);
        return { success: true };
      } catch (err) {
        console.error('[IpcHandlers] SUGGESTION_DISMISS error:', err);
        return { success: false, error: String(err) };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SUGGESTION_GET_RECENT,
    async (_event, limit: number = 20) => {
      try {
        return getRecentSuggestions(limit);
      } catch (err) {
        console.error('[IpcHandlers] SUGGESTION_GET_RECENT error:', err);
        return [];
      }
    },
  );
}
