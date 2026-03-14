// ============================================================
// WorkFlow AI — Settings IPC Handlers
// Handles: SETTINGS_GET, SETTINGS_UPDATE,
//          SETTINGS_API_KEY_SET, SETTINGS_API_KEY_TEST
// ============================================================

import { ipcMain } from 'electron';
import { IPC_CHANNELS, type UserSettings } from '../../shared/types';
import {
  testApiKey,
  saveApiKey,
  getApiKeyConfigured,
} from '../claude-api';
import {
  getSettings,
  updateSettings as dbUpdateSettings,
} from '../database';
import { updateCaptureSettings } from '../capture-engine';

/**
 * Registers all settings-related IPC handlers.
 * Handles reading/writing user preferences and API key management.
 */
export function registerSettingsHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    try {
      const settings = getSettings();
      // Overlay the live apiKeyConfigured from claude-api
      return { ...settings, apiKeyConfigured: getApiKeyConfigured() };
    } catch (err) {
      console.error('[IpcHandlers] SETTINGS_GET error:', err);
      return null;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_UPDATE,
    async (_event, partial: Partial<UserSettings>) => {
      try {
        // Don't allow renderer to overwrite apiKeyConfigured directly
        const { apiKeyConfigured: _ignored, ...safe } = partial as Partial<UserSettings> & {
          apiKeyConfigured?: boolean;
        };
        dbUpdateSettings(safe);

        // Propagate capture-relevant settings immediately
        updateCaptureSettings({
          captureIntervalMs: safe.captureIntervalMs,
          changeThreshold: safe.changeThreshold,
          excludedApps: safe.excludedApps,
        });

        return { success: true };
      } catch (err) {
        console.error('[IpcHandlers] SETTINGS_UPDATE error:', err);
        return { success: false, error: String(err) };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_API_KEY_SET,
    async (_event, key: string) => {
      try {
        saveApiKey(key.trim());
        dbUpdateSettings({ apiKeyConfigured: true });
        return { success: true };
      } catch (err) {
        console.error('[IpcHandlers] SETTINGS_API_KEY_SET error:', err);
        return { success: false, error: String(err) };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_API_KEY_TEST,
    async (_event, key: string) => {
      try {
        const valid = await testApiKey(key.trim());
        return { success: true, valid };
      } catch (err) {
        console.error('[IpcHandlers] SETTINGS_API_KEY_TEST error:', err);
        return { success: false, valid: false, error: String(err) };
      }
    },
  );
}
