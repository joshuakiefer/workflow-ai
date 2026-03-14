// ============================================================
// WorkFlow AI — Monitoring IPC Handlers
// Handles: MONITORING_START, MONITORING_PAUSE,
//          MONITORING_STOP, MONITORING_STATUS
// ============================================================

import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '../../shared/types';
import {
  startCapture,
  pauseCapture,
  stopCapture,
  getStatus,
} from '../capture-engine';
import { getSettings } from '../database';
import { sendToRenderer } from './index';

/**
 * Registers all monitoring-related IPC handlers.
 * Controls the capture engine lifecycle from the renderer.
 */
export function registerMonitoringHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.MONITORING_START, async () => {
    try {
      const settings = getSettings();
      startCapture({
        captureIntervalMs: settings.captureIntervalMs,
        changeThreshold: settings.changeThreshold,
        excludedApps: settings.excludedApps,
      });
      const status = getStatus();
      sendToRenderer(IPC_CHANNELS.MONITORING_STATUS_CHANGED, status);
      return { success: true, status };
    } catch (err) {
      console.error('[IpcHandlers] MONITORING_START error:', err);
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MONITORING_PAUSE, async () => {
    try {
      pauseCapture();
      const status = getStatus();
      sendToRenderer(IPC_CHANNELS.MONITORING_STATUS_CHANGED, status);
      return { success: true, status };
    } catch (err) {
      console.error('[IpcHandlers] MONITORING_PAUSE error:', err);
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MONITORING_STOP, async () => {
    try {
      stopCapture();
      const status = getStatus();
      sendToRenderer(IPC_CHANNELS.MONITORING_STATUS_CHANGED, status);
      return { success: true, status };
    } catch (err) {
      console.error('[IpcHandlers] MONITORING_STOP error:', err);
      return { success: false, error: String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MONITORING_STATUS, async () => {
    return { status: getStatus() };
  });
}
