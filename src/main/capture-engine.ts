// ============================================================
// WorkFlow AI — Screen Capture Engine
// Adaptive capture loop using Electron's desktopCapturer.
// All image data stays in-memory — nothing is written to disk.
// ============================================================

import { desktopCapturer } from 'electron';
import { getActiveApp, isAppExcluded } from './app-detector';
import type { AppCategory, CaptureMetadata, MonitoringStatus, UserSettings } from '../shared/types';

// ---- Types ---------------------------------------------------

export interface CaptureFrame {
  /** Raw image data as Buffer (JPEG) */
  imageBuffer: Buffer;
  /** Base64-encoded JPEG for Claude API */
  imageBase64: string;
  /** Metadata about this capture */
  metadata: CaptureMetadata;
}

type CaptureCallback = (frame: CaptureFrame) => void;

// ---- State ---------------------------------------------------

/** Ring buffer — last N captures stored in memory */
const RING_BUFFER_SIZE = 5;
const ringBuffer: CaptureFrame[] = [];

let captureTimer: ReturnType<typeof setTimeout> | null = null;
let monitoringStatus: MonitoringStatus = 'off';
let captureListeners: CaptureCallback[] = [];

/** Most recent raw pixel samples for change detection */
let lastPixelSamples: Uint8Array | null = null;

/** Current effective settings (updated from ipc-handlers when settings change) */
let currentSettings: Pick<
  UserSettings,
  'captureIntervalMs' | 'changeThreshold' | 'excludedApps'
> = {
  captureIntervalMs: 10_000,
  changeThreshold: 0.05,
  excludedApps: [],
};

// ---- Ring Buffer Helpers -------------------------------------

function pushToRingBuffer(frame: CaptureFrame): void {
  if (ringBuffer.length >= RING_BUFFER_SIZE) {
    ringBuffer.shift();
  }
  ringBuffer.push(frame);
}

/** Returns up to N recent captures, newest last */
export function getRecentCaptures(n: number = RING_BUFFER_SIZE): CaptureFrame[] {
  return ringBuffer.slice(-n);
}

// ---- Change Detection ----------------------------------------

/**
 * Sample a grid of pixels from raw RGBA buffer to get a quick
 * fingerprint for change detection.
 */
function samplePixels(data: Uint8Array, width: number, height: number, gridSize = 20): Uint8Array {
  const samples = new Uint8Array(gridSize * gridSize * 3); // RGB only
  const stepX = Math.floor(width / gridSize);
  const stepY = Math.floor(height / gridSize);

  let si = 0;
  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const x = gx * stepX;
      const y = gy * stepY;
      const pixelIndex = (y * width + x) * 4; // RGBA
      samples[si++] = data[pixelIndex]!;     // R
      samples[si++] = data[pixelIndex + 1]!; // G
      samples[si++] = data[pixelIndex + 2]!; // B
    }
  }
  return samples;
}

/**
 * Computes the fraction of sampled pixels that differ significantly
 * between two fingerprints.  Returns a value 0–1.
 */
function computeChangeFraction(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) return 1; // treat as full change
  let changed = 0;
  const PIXEL_THRESHOLD = 15; // per-channel delta to count as "changed"
  const pixelCount = a.length / 3;

  for (let i = 0; i < a.length; i += 3) {
    const dr = Math.abs(a[i]! - b[i]!);
    const dg = Math.abs(a[i + 1]! - b[i + 1]!);
    const db = Math.abs(a[i + 2]! - b[i + 2]!);
    if (dr > PIXEL_THRESHOLD || dg > PIXEL_THRESHOLD || db > PIXEL_THRESHOLD) {
      changed++;
    }
  }
  return changed / pixelCount;
}

// ---- Core Capture Logic --------------------------------------

async function captureScreen(): Promise<void> {
  if (monitoringStatus !== 'active') return;

  try {
    // Check if the current app is excluded
    const activeApp = getActiveApp();
    if (isAppExcluded(activeApp.name, currentSettings.excludedApps)) {
      console.log(`[CaptureEngine] Skipping — excluded app: ${activeApp.name}`);
      scheduleNext();
      return;
    }

    // Grab all screen sources (primary display)
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 },
    });

    if (!sources.length) {
      console.warn('[CaptureEngine] No screen sources found');
      scheduleNext();
      return;
    }

    // Use the first source (primary display)
    const source = sources[0]!;
    const thumbnail = source.thumbnail;

    // Convert NativeImage to Buffer
    const imageBuffer = thumbnail.toJPEG(80); // quality 80 for size/quality balance
    const width = thumbnail.getSize().width;
    const height = thumbnail.getSize().height;

    // Change detection using sampled pixels
    const bitmapBuffer = thumbnail.toBitmap(); // raw RGBA
    const bitmapData = new Uint8Array(bitmapBuffer);
    const samples = samplePixels(bitmapData, width, height);

    let hasChanged = true;
    if (lastPixelSamples) {
      const changeFraction = computeChangeFraction(lastPixelSamples, samples);
      hasChanged = changeFraction >= currentSettings.changeThreshold;
      if (!hasChanged) {
        console.log(
          `[CaptureEngine] Skipping — change fraction ${(changeFraction * 100).toFixed(1)}% below threshold`,
        );
        scheduleNext();
        return;
      }
    }
    lastPixelSamples = samples;

    const imageBase64 = imageBuffer.toString('base64');
    const metadata: CaptureMetadata = {
      timestamp: new Date().toISOString(),
      activeApp: activeApp.name,
      appCategory: activeApp.category as AppCategory,
      windowTitle: activeApp.windowTitle,
      hasChanged,
      width,
      height,
    };

    const frame: CaptureFrame = { imageBuffer, imageBase64, metadata };
    pushToRingBuffer(frame);

    // Notify all registered listeners
    for (const listener of captureListeners) {
      try {
        listener(frame);
      } catch (err) {
        console.error('[CaptureEngine] Listener error:', err);
      }
    }

    console.log(
      `[CaptureEngine] Captured — app: ${metadata.activeApp} (${metadata.appCategory}), ` +
        `size: ${width}x${height}, changed: ${hasChanged}`,
    );
  } catch (err) {
    console.error('[CaptureEngine] Capture failed:', err);
    // Emit capture error so renderer can display it
    emitError(err instanceof Error ? err.message : String(err));
  }

  scheduleNext();
}

let captureErrorListeners: ((msg: string) => void)[] = [];

function emitError(message: string): void {
  for (const listener of captureErrorListeners) {
    try {
      listener(message);
    } catch {}
  }
}

function scheduleNext(): void {
  if (monitoringStatus !== 'active') return;
  captureTimer = setTimeout(() => {
    void captureScreen();
  }, currentSettings.captureIntervalMs);
}

// ---- Public API ----------------------------------------------

/**
 * Starts the capture loop.  Idempotent if already active.
 */
export function startCapture(
  settings?: Partial<typeof currentSettings>,
): void {
  if (settings) {
    currentSettings = { ...currentSettings, ...settings };
  }

  if (monitoringStatus === 'active') {
    console.log('[CaptureEngine] Already active');
    return;
  }

  monitoringStatus = 'active';
  lastPixelSamples = null; // reset change baseline
  console.log(
    `[CaptureEngine] Starting capture loop (interval: ${currentSettings.captureIntervalMs}ms)`,
  );

  // Capture immediately, then schedule
  void captureScreen();
}

/**
 * Pauses the capture loop without clearing the ring buffer.
 */
export function pauseCapture(): void {
  if (monitoringStatus !== 'active') return;
  monitoringStatus = 'paused';
  if (captureTimer) {
    clearTimeout(captureTimer);
    captureTimer = null;
  }
  console.log('[CaptureEngine] Paused');
}

/**
 * Stops the capture loop and clears the ring buffer.
 */
export function stopCapture(): void {
  monitoringStatus = 'off';
  if (captureTimer) {
    clearTimeout(captureTimer);
    captureTimer = null;
  }
  ringBuffer.length = 0;
  lastPixelSamples = null;
  console.log('[CaptureEngine] Stopped and buffer cleared');
}

/**
 * Updates capture settings without restarting the loop.
 */
export function updateCaptureSettings(
  settings: Partial<typeof currentSettings>,
): void {
  currentSettings = { ...currentSettings, ...settings };
}

/**
 * Returns the current monitoring status.
 */
export function getStatus(): MonitoringStatus {
  return monitoringStatus;
}

/**
 * Registers a callback that fires whenever a new capture is taken.
 * Returns an unsubscribe function.
 */
export function onCapture(callback: CaptureCallback): () => void {
  captureListeners.push(callback);
  return () => {
    captureListeners = captureListeners.filter((l) => l !== callback);
  };
}

/**
 * Registers a callback for capture errors.
 * Returns an unsubscribe function.
 */
export function onCaptureError(callback: (msg: string) => void): () => void {
  captureErrorListeners.push(callback);
  return () => {
    captureErrorListeners = captureErrorListeners.filter((l) => l !== callback);
  };
}
