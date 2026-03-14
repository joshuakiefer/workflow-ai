// ============================================================
// WorkFlow AI — Window Control IPC Handlers
// Handles: WINDOW_MINIMIZE, WINDOW_TOGGLE_OVERLAY
// ============================================================

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/types';
import { getMainWindow } from './index';

/**
 * Registers all window-control IPC handlers.
 * Exposes minimize and overlay-toggle actions to the renderer.
 */
export function registerWindowHandlers(): void {
  ipcMain.on(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    const win = getMainWindow();
    if (win) {
      win.minimize();
    }
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_TOGGLE_OVERLAY, () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isVisible()) {
      win.hide();
    } else {
      win.show();
      win.focus();
    }
  });
}
