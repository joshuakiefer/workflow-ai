// ============================================================
// WorkFlow AI — Credential Store
// Isolated, single-responsibility service for persisting the
// Anthropic API key using electron-store.
//
// WHY THE require() WRAPPER EXISTS
// ---------------------------------
// electron-store ≥ v10 is an ESM-only package. However, the
// Electron main process is compiled with `"module": "commonjs"`
// (see tsconfig.main.json) because Electron's Node.js runtime
// does not yet support top-level await with native ESM in the
// way a standard Node server would. Using a static `import`
// statement against an ESM-only package from a CJS module
// throws at startup ("require() of ES Module not supported").
//
// The workaround is to lazily `require()` the package inside a
// function that only runs after the Electron `app` is ready,
// at which point the dynamic require resolves correctly via
// the `esm` interop layer that electron-builder injects.
//
// References:
//   https://github.com/sindresorhus/electron-store/issues/268
//   https://www.electronjs.org/docs/latest/tutorial/esm
// ============================================================

// ---- Internal Types -----------------------------------------

/**
 * Minimal typed interface for the electron-store API subset we use.
 * Keeps the rest of the codebase independent of the electron-store
 * package typings.
 */
interface RawStore {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  delete(key: string): void;
}

// ---- Public Interface ---------------------------------------

/**
 * Public API for reading and writing the persisted Anthropic API key.
 * All methods are synchronous; electron-store writes are immediate.
 */
export interface CredentialStore {
  /**
   * Returns the stored API key, or `null` if none has been saved.
   */
  getApiKey(): string | null;

  /**
   * Persists `key` to the OS-level storage.
   * Overwrites any previously stored value.
   *
   * @param key A non-empty Anthropic API key string.
   */
  setApiKey(key: string): void;

  /**
   * Deletes the stored API key.
   * After calling this, `getApiKey()` will return `null`.
   */
  clearApiKey(): void;

  /**
   * Returns `true` if an API key has been stored and is non-empty.
   */
  hasApiKey(): boolean;
}

// ---- Store Key Constant -------------------------------------

/** The key name used inside the electron-store JSON file */
const API_KEY_FIELD = 'anthropicApiKey' as const;

// ---- Implementation -----------------------------------------

/**
 * Concrete implementation of `CredentialStore` backed by electron-store.
 * Constructed once and held in the module-level singleton.
 */
class ElectronCredentialStore implements CredentialStore {
  private readonly _store: RawStore;

  constructor(store: RawStore) {
    this._store = store;
  }

  getApiKey(): string | null {
    const value = this._store.get(API_KEY_FIELD);
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
    return null;
  }

  setApiKey(key: string): void {
    if (!key || key.trim().length === 0) {
      throw new Error('API key must be a non-empty string.');
    }
    this._store.set(API_KEY_FIELD, key.trim());
  }

  clearApiKey(): void {
    this._store.delete(API_KEY_FIELD);
  }

  hasApiKey(): boolean {
    return this.getApiKey() !== null;
  }
}

// ---- Singleton Factory --------------------------------------

/** Module-level singleton — initialised on first call to `getCredentialStore()` */
let _instance: CredentialStore | null = null;

/**
 * Returns the shared `CredentialStore` singleton.
 *
 * The underlying electron-store instance is created lazily on first
 * access. This defers the `require('electron-store')` call until
 * after the Electron `app` is ready, avoiding startup-order issues.
 *
 * Store file: `~/.config/workflow-ai-credentials/config.json`
 * (exact path is OS-dependent; electron-store handles this).
 *
 * @example
 * import { getCredentialStore } from '../main/credential-store';
 *
 * const credentials = getCredentialStore();
 * if (!credentials.hasApiKey()) {
 *   throw new Error('No API key configured.');
 * }
 * const key = credentials.getApiKey()!;
 */
export function getCredentialStore(): CredentialStore {
  if (!_instance) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ElectronStore = require('electron-store') as {
      default: new (options?: { name?: string }) => RawStore;
    };

    const rawStore = new ElectronStore.default({
      name: 'workflow-ai-credentials',
    });

    _instance = new ElectronCredentialStore(rawStore);
  }

  return _instance;
}
