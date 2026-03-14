// ============================================================
// WorkFlow AI — IPC Orchestrator
// Imports and wires up all domain-specific IPC modules.
// Holds shared state (mainWindow, recentContext) consumed by
// the individual modules via the exported helpers below.
// ============================================================

import { BrowserWindow } from 'electron';
import { registerMonitoringHandlers } from './monitoring';
import { setupCaptureAnalysisPipeline } from './capture-pipeline';
import { registerSuggestionHandlers } from './suggestions';
import { registerChatHandlers } from './chat';
import { registerSettingsHandlers } from './settings';
import { registerSessionHandlers } from './session';
import { registerWindowHandlers } from './window';

// ---- Shared state --------------------------------------------

/** Handle to the main BrowserWindow — set via setMainWindow() */
let mainWindow: BrowserWindow | null = null;

/** Rolling list of raw analysis text shared between capture pipeline and chat */
export const recentContext: string[] = [];

// ---- Exported helpers ----------------------------------------

/**
 * Store a reference to the main BrowserWindow so IPC modules can
 * send events to the renderer.
 */
export function setMainWindow(win: BrowserWindow): void {
  mainWindow = win;
}

/**
 * Send a message to the renderer process on the given channel.
 * Silently no-ops if the window has been destroyed.
 */
export function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

/**
 * Returns the shared rolling context array used by the capture pipeline
 * and chat handlers.
 */
export function getRecentContext(): string[] {
  return recentContext;
}

/**
 * Returns the current main BrowserWindow reference, or null if it has
 * not been set or has been destroyed. Used by window control handlers.
 */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
}

// ---- Orchestrator --------------------------------------------

/**
 * Registers all IPC handlers and sets up the capture→analysis pipeline.
 * Should be called once from index.ts after initDatabase().
 */
export function setupIpcHandlers(): void {
  registerMonitoringHandlers();
  registerSuggestionHandlers();
  registerChatHandlers();
  registerSettingsHandlers();
  registerSessionHandlers();
  registerWindowHandlers();
  setupCaptureAnalysisPipeline();
  console.log('[IpcHandlers] All handlers registered');
}
