// ============================================================
// WorkFlow AI — Structured Logger
// Replaces scattered console.log/warn/error calls with a
// levelled, module-tagged logger. Debug output is suppressed
// in production; each line carries an ISO timestamp, level,
// and module name for easy log filtering.
// ============================================================

// ---- Types --------------------------------------------------

/** Available log levels in ascending severity order */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * A logger instance scoped to a single module.
 * Obtain one via `createLogger(moduleName)`.
 */
export interface Logger {
  /** Verbose detail — only emitted in development mode */
  debug(message: string, ...args: unknown[]): void;
  /** General operational messages */
  info(message: string, ...args: unknown[]): void;
  /** Non-fatal unexpected conditions */
  warn(message: string, ...args: unknown[]): void;
  /** Failures that require attention */
  error(message: string, ...args: unknown[]): void;
  /**
   * Rate-limited log call for hot paths (e.g. the capture loop).
   * Only emits one log per `intervalMs` for the given `key`.
   *
   * @param key       Unique identifier for this throttle bucket
   * @param intervalMs Minimum milliseconds between emissions
   * @param level     Log level to use when the message is emitted
   * @param message   Log message
   * @param args      Optional additional arguments
   *
   * @example
   * log.throttled('skip-unchanged', 5000, 'debug', 'Skipping unchanged frame');
   */
  throttled(
    key: string,
    intervalMs: number,
    level: LogLevel,
    message: string,
    ...args: unknown[]
  ): void;
}

// ---- Production Mode Detection ------------------------------

/**
 * Whether the logger is currently in production (quiet) mode.
 * Initialised from the environment; can be overridden at runtime
 * via `setProductionMode()`.
 *
 * Detection order:
 * 1. Explicit override via `setProductionMode()`
 * 2. `app.isPackaged` if the Electron `app` object is accessible
 * 3. `NODE_ENV !== 'development'` as a safe default
 */
let _isProduction: boolean | null = null;

function resolveProductionMode(): boolean {
  if (_isProduction !== null) return _isProduction;

  // Try Electron's app.isPackaged — only available in the main process
  try {
    // Dynamic require avoids bundler errors in the renderer process
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { app } = require('electron') as { app: { isPackaged: boolean } };
    if (typeof app?.isPackaged === 'boolean') {
      return app.isPackaged;
    }
  } catch {
    // Not in an Electron context — fall through to env check
  }

  // Renderer / Node.js / test: treat anything other than 'development' as prod
  const isDev =
    process.env.NODE_ENV === 'development' ||
    (typeof process !== 'undefined' && !process.versions?.electron);
  return !isDev;
}

/**
 * Override the auto-detected production mode flag.
 * Call this early in the Electron main process with `app.isPackaged`
 * so all subsequent loggers inherit the correct mode.
 *
 * @example
 * import { setProductionMode } from '../shared/logger';
 * setProductionMode(app.isPackaged);
 */
export function setProductionMode(flag: boolean): void {
  _isProduction = flag;
}

// ---- Level Ordering -----------------------------------------

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/** Minimum level emitted; 'info' in production, 'debug' in development */
function getMinLevel(): LogLevel {
  return resolveProductionMode() ? 'info' : 'debug';
}

function isLevelEnabled(level: LogLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[getMinLevel()];
}

// ---- Throttle State -----------------------------------------

/**
 * Global throttle registry.
 * Keys are arbitrary strings supplied by callers; values are the
 * timestamp (ms) of the last emission for that key.
 */
const _throttleRegistry = new Map<string, number>();

// ---- Core Emit ----------------------------------------------

/**
 * Formats and emits a single log line.
 * Format: `[2026-03-05T12:00:00.000Z] [INFO] [CaptureEngine] message`
 */
function emit(
  level: LogLevel,
  moduleName: string,
  message: string,
  args: unknown[],
): void {
  if (!isLevelEnabled(level)) return;

  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level.toUpperCase()}] [${moduleName}]`;
  const line = `${prefix} ${message}`;

  switch (level) {
    case 'debug':
    case 'info':
      if (args.length > 0) {
        console.log(line, ...args);
      } else {
        console.log(line);
      }
      break;
    case 'warn':
      if (args.length > 0) {
        console.warn(line, ...args);
      } else {
        console.warn(line);
      }
      break;
    case 'error':
      if (args.length > 0) {
        console.error(line, ...args);
      } else {
        console.error(line);
      }
      break;
  }
}

// ---- Factory ------------------------------------------------

/**
 * Creates a logger instance scoped to `moduleName`.
 *
 * All log lines will include the module name tag, e.g.:
 * `[2026-03-05T12:00:00.000Z] [INFO] [CaptureEngine] Starting capture loop`
 *
 * @param moduleName  Short identifier for the calling module, e.g. `'CaptureEngine'`
 * @returns           A `Logger` instance bound to that module
 *
 * @example
 * import { createLogger } from '../shared/logger';
 * const log = createLogger('CaptureEngine');
 *
 * log.info('Starting capture loop');
 * log.debug('Frame details', { width, height }); // suppressed in production
 * log.throttled('skip-unchanged', 5000, 'debug', 'Skipping unchanged frame');
 */
export function createLogger(moduleName: string): Logger {
  return {
    debug(message: string, ...args: unknown[]): void {
      emit('debug', moduleName, message, args);
    },

    info(message: string, ...args: unknown[]): void {
      emit('info', moduleName, message, args);
    },

    warn(message: string, ...args: unknown[]): void {
      emit('warn', moduleName, message, args);
    },

    error(message: string, ...args: unknown[]): void {
      emit('error', moduleName, message, args);
    },

    throttled(
      key: string,
      intervalMs: number,
      level: LogLevel,
      message: string,
      ...args: unknown[]
    ): void {
      if (!isLevelEnabled(level)) return;

      const now = Date.now();
      const lastEmit = _throttleRegistry.get(key) ?? 0;

      if (now - lastEmit < intervalMs) return;

      _throttleRegistry.set(key, now);
      emit(level, moduleName, message, args);
    },
  };
}
