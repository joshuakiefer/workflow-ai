// ============================================================
// WorkFlow AI — Session IPC Handlers
// Handles: SESSION_CURRENT, SESSION_SUMMARY
// ============================================================

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/types';
import { getUsageStats } from '../claude-api';
import { getCurrentSession } from '../database';

/**
 * Registers all session-related IPC handlers.
 * Exposes current session data and aggregated usage statistics
 * to the renderer.
 */
export function registerSessionHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SESSION_CURRENT, async () => {
    try {
      return getCurrentSession();
    } catch (err) {
      console.error('[IpcHandlers] SESSION_CURRENT error:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_SUMMARY, async () => {
    try {
      const session = getCurrentSession();
      const usage = getUsageStats();
      return {
        ...session,
        apiCallCount: usage.totalCalls,
        estimatedCost: usage.estimatedCost,
      };
    } catch (err) {
      console.error('[IpcHandlers] SESSION_SUMMARY error:', err);
      return null;
    }
  });
}
