// ============================================================
// WorkFlow AI — Main Entry Point
// Creates the overlay BrowserWindow, system tray, global
// shortcuts, and wires up all IPC modules.
// ============================================================

import {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  nativeImage,
  Tray,
  screen,
} from 'electron';
import path from 'path';
import { initDatabase } from './database';
import { setupIpcHandlers, setMainWindow } from './ipc';
import { startCapture, stopCapture, pauseCapture, getStatus } from './capture-engine';
import { getSettings } from './database';
import { IPC_CHANNELS } from '../shared/types';

// ---- Constants -----------------------------------------------

const isDev = process.env['NODE_ENV'] === 'development' || !app.isPackaged;

// ---- Window Reference ----------------------------------------

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

// ---- Window Creation -----------------------------------------

function createMainWindow(): BrowserWindow {
  const { width: screenWidth, height: screenHeight } =
    screen.getPrimaryDisplay().workAreaSize;

  // Overlay dimensions — compact panel, positioned top-right by default
  const OVERLAY_WIDTH = 380;
  const OVERLAY_HEIGHT = 700;
  const MARGIN = 16;

  const settings = (() => {
    try {
      return getSettings();
    } catch {
      return null;
    }
  })();

  const position = settings?.overlayPosition ?? 'top-right';
  const opacity = settings?.overlayOpacity ?? 0.95;

  const { x, y } = computeWindowPosition(
    position,
    OVERLAY_WIDTH,
    OVERLAY_HEIGHT,
    MARGIN,
    screenWidth,
    screenHeight,
  );

  const win = new BrowserWindow({
    x,
    y,
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    hasShadow: false,
    // Click-through is enabled globally; the renderer disables it on
    // mouse-enter of the actual panel via IPC (handled in index.ts)
    // We start NOT click-through so the app can receive initial interaction
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setOpacity(opacity);

  // Load the renderer
  if (isDev) {
    void win.loadURL('http://localhost:5173');
    win.webContents.openDevTools({ mode: 'detach' });
    console.log('[Main] Loaded dev server at http://localhost:5173');
  } else {
    void win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    console.log('[Main] Loaded production build');
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  // On macOS: keep the window above everything including full-screen apps
  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  return win;
}

function computeWindowPosition(
  position: string,
  width: number,
  height: number,
  margin: number,
  screenWidth: number,
  screenHeight: number,
): { x: number; y: number } {
  switch (position) {
    case 'top-left':
      return { x: margin, y: margin };
    case 'bottom-right':
      return { x: screenWidth - width - margin, y: screenHeight - height - margin };
    case 'bottom-left':
      return { x: margin, y: screenHeight - height - margin };
    case 'top-right':
    default:
      return { x: screenWidth - width - margin, y: margin };
  }
}

// ---- System Tray ---------------------------------------------

function createTray(): Tray {
  // Use a template image (monochrome) for macOS dark/light mode support
  const iconPath = path.join(
    __dirname,
    '..',
    '..',
    'assets',
    process.platform === 'darwin' ? 'tray-icon-mac.png' : 'tray-icon.png',
  );

  let trayIcon: Tray;
  try {
    trayIcon = new Tray(nativeImage.createFromPath(iconPath));
  } catch {
    // Fallback to an empty NativeImage if icon is missing (dev environment)
    trayIcon = new Tray(nativeImage.createEmpty());
  }

  trayIcon.setToolTip('WorkFlow AI');
  updateTrayMenu(trayIcon);

  trayIcon.on('double-click', () => {
    toggleWindowVisibility();
  });

  return trayIcon;
}

function updateTrayMenu(trayInstance: Tray): void {
  const status = getStatus();
  const isMonitoring = status === 'active';
  const isPaused = status === 'paused';

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'WorkFlow AI',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Start Monitoring',
      enabled: !isMonitoring,
      click: () => {
        const settings = getSettings();
        startCapture({
          captureIntervalMs: settings.captureIntervalMs,
          changeThreshold: settings.changeThreshold,
          excludedApps: settings.excludedApps,
        });
        broadcastStatusChange();
        updateTrayMenu(trayInstance);
      },
    },
    {
      label: 'Pause Monitoring',
      enabled: isMonitoring,
      click: () => {
        pauseCapture();
        broadcastStatusChange();
        updateTrayMenu(trayInstance);
      },
    },
    {
      label: 'Resume Monitoring',
      enabled: isPaused,
      click: () => {
        startCapture();
        broadcastStatusChange();
        updateTrayMenu(trayInstance);
      },
    },
    { type: 'separator' },
    {
      label: 'Open Chat',
      click: () => {
        showWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('navigate', '/chat');
        }
      },
    },
    {
      label: 'Settings',
      click: () => {
        showWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('navigate', '/settings');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit WorkFlow AI',
      click: () => {
        app.quit();
      },
    },
  ]);

  trayInstance.setContextMenu(contextMenu);
}

function broadcastStatusChange(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(
      IPC_CHANNELS.MONITORING_STATUS_CHANGED,
      getStatus(),
    );
  }
}

// ---- Window Show/Hide ----------------------------------------

function toggleWindowVisibility(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    showWindow();
  }
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.show();
  mainWindow.focus();
}

// ---- Global Shortcuts ----------------------------------------

function registerGlobalShortcuts(): void {
  let settings: { hotkeyToggle: string; hotkeyChat: string };
  try {
    settings = getSettings();
  } catch {
    settings = {
      hotkeyToggle: 'CommandOrControl+Shift+M',
      hotkeyChat: 'CommandOrControl+Shift+Space',
    };
  }

  // Toggle monitoring
  const toggleRegistered = globalShortcut.register(
    settings.hotkeyToggle,
    () => {
      const status = getStatus();
      if (status === 'active') {
        pauseCapture();
      } else {
        const s = getSettings();
        startCapture({
          captureIntervalMs: s.captureIntervalMs,
          changeThreshold: s.changeThreshold,
          excludedApps: s.excludedApps,
        });
      }
      broadcastStatusChange();
      if (tray) updateTrayMenu(tray);
    },
  );

  if (!toggleRegistered) {
    console.warn(
      `[Main] Could not register hotkey: ${settings.hotkeyToggle}`,
    );
  } else {
    console.log(`[Main] Registered toggle hotkey: ${settings.hotkeyToggle}`);
  }

  // Open chat
  const chatRegistered = globalShortcut.register(settings.hotkeyChat, () => {
    showWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('navigate', '/chat');
    }
  });

  if (!chatRegistered) {
    console.warn(`[Main] Could not register hotkey: ${settings.hotkeyChat}`);
  } else {
    console.log(`[Main] Registered chat hotkey: ${settings.hotkeyChat}`);
  }
}

// ---- App Lifecycle -------------------------------------------

app.whenReady().then(() => {
  console.log('[Main] App ready — initialising WorkFlow AI');

  // 1. Init database (must be before IPC handlers which call getSettings)
  try {
    initDatabase();
  } catch (err) {
    console.error('[Main] FATAL: Database init failed:', err);
    app.quit();
    return;
  }

  // 2. Create the overlay window
  mainWindow = createMainWindow();

  // 3. Register IPC handlers
  setMainWindow(mainWindow);
  setupIpcHandlers();

  // 4. Create system tray
  tray = createTray();

  // 5. Register global shortcuts
  registerGlobalShortcuts();

  // 6. Auto-start monitoring if configured
  try {
    const settings = getSettings();
    if (settings.autoStartMonitoring && settings.apiKeyConfigured) {
      console.log('[Main] Auto-starting monitoring (from settings)');
      startCapture({
        captureIntervalMs: settings.captureIntervalMs,
        changeThreshold: settings.changeThreshold,
        excludedApps: settings.excludedApps,
      });
      // Tray menu update will happen after mainWindow is fully loaded
      mainWindow.webContents.once('did-finish-load', () => {
        broadcastStatusChange();
        if (tray) updateTrayMenu(tray);
      });
    }
  } catch (err) {
    console.warn('[Main] Auto-start check failed:', err);
  }

  console.log('[Main] WorkFlow AI initialised successfully');
});

// On macOS, re-create the window when dock icon is clicked and no windows exist
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    mainWindow = createMainWindow();
    setMainWindow(mainWindow);
    if (tray) updateTrayMenu(tray);
  } else {
    showWindow();
  }
});

// Quit when all windows are closed (except on macOS where the app stays
// in the tray/dock until explicitly quit)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  console.log('[Main] App quitting — cleaning up');
  try {
    stopCapture();
  } catch {}
  globalShortcut.unregisterAll();
});

app.on('will-quit', () => {
  // Ensure global shortcuts are unregistered
  globalShortcut.unregisterAll();
});
