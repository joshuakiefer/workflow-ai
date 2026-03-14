// ============================================================
// WorkFlow AI — Application Detector
// Detects the currently focused application on Windows/macOS
// and maps it to an AppCategory for context-aware suggestions
// ============================================================

import { execSync } from 'child_process';
import type { AppCategory } from '../shared/types';

// ---- Type Definitions ----------------------------------------

export interface ActiveAppInfo {
  /** Raw process/app name returned by OS */
  name: string;
  /** Mapped category for Claude prompt targeting */
  category: AppCategory;
  /** Active window title (may be empty if unavailable) */
  windowTitle: string;
}

// ---- App Name → Category Mapping Table -----------------------

/**
 * Maps known process/application names to AppCategory.
 * Keys are uppercase for case-insensitive matching on Windows;
 * macOS app names are title-cased.
 */
const APP_CATEGORY_MAP: Record<string, AppCategory> = {
  // Excel (Windows / macOS)
  'EXCEL.EXE': 'excel',
  'MICROSOFT EXCEL': 'excel',

  // QuickBooks (Windows / macOS)
  'QBW32.EXE': 'quickbooks',
  'QBW.EXE': 'quickbooks',
  'QUICKBOOKS': 'quickbooks',
  'INTUIT QUICKBOOKS': 'quickbooks',
  'QBDT': 'quickbooks',

  // Google Sheets (browser-based, detected via window title heuristic)
  // Primary detection is done via window title in categorizeByTitle()

  // Browsers
  'CHROME.EXE': 'browser',
  'MSEDGE.EXE': 'browser',
  'FIREFOX.EXE': 'browser',
  'BRAVE.EXE': 'browser',
  'OPERA.EXE': 'browser',
  'ARC.EXE': 'browser',
  'GOOGLE CHROME': 'browser',
  'MICROSOFT EDGE': 'browser',
  'FIREFOX': 'browser',
  'BRAVE BROWSER': 'browser',
  'SAFARI': 'browser',
  'ARC': 'browser',

  // Word
  'WINWORD.EXE': 'word',
  'MICROSOFT WORD': 'word',

  // PowerPoint
  'POWERPNT.EXE': 'powerpoint',
  'MICROSOFT POWERPOINT': 'powerpoint',

  // PDF viewers
  'ACRORD32.EXE': 'pdf-viewer',
  'ACROBAT.EXE': 'pdf-viewer',
  'FOXIT READER.EXE': 'pdf-viewer',
  'SUMATRAPDF.EXE': 'pdf-viewer',
  'ADOBE ACROBAT': 'pdf-viewer',
  'ADOBE ACROBAT READER': 'pdf-viewer',
  'FOXIT READER': 'pdf-viewer',
  'SKIM': 'pdf-viewer',          // macOS
  'PREVIEW': 'pdf-viewer',        // macOS (PDFs opened in Preview)

  // Email clients
  'OUTLOOK.EXE': 'email',
  'THUNDERBIRD.EXE': 'email',
  'MICROSOFT OUTLOOK': 'email',
  'THUNDERBIRD': 'email',
  'AIRMAIL': 'email',
  'MIMESTREAM': 'email',
  'MAIL': 'email',               // macOS Mail.app
};

// ---- Window Title Heuristics ---------------------------------

/**
 * Refines the category based on the window title when the app
 * itself is a generic container (e.g. a browser hosting Sheets).
 */
function categorizeByTitle(
  baseCategory: AppCategory,
  windowTitle: string,
): AppCategory {
  const lower = windowTitle.toLowerCase();

  if (lower.includes('google sheets') || lower.includes('sheets.google')) {
    return 'google-sheets';
  }
  if (
    lower.includes('google docs') ||
    lower.includes('docs.google') &&
    !lower.includes('sheets') &&
    !lower.includes('slides')
  ) {
    return 'word'; // Treat Google Docs like Word for suggestions
  }
  if (lower.includes('gmail') || lower.includes('mail.google')) {
    return 'email';
  }
  if (lower.includes('quickbooks online') || lower.includes('qbo')) {
    return 'quickbooks';
  }

  return baseCategory;
}

// ---- Platform-Specific Active App Detection ------------------

/**
 * Returns the name of the focused application on macOS using
 * AppleScript via osascript.
 */
function getActiveAppMac(): { name: string; windowTitle: string } {
  try {
    const name = execSync(
      'osascript -e "tell application \\"System Events\\" to get name of first application process whose frontmost is true"',
      { timeout: 1500, stdio: ['pipe', 'pipe', 'pipe'] },
    )
      .toString()
      .trim();

    // Attempt to get window title for the frontmost app
    let windowTitle = '';
    try {
      windowTitle = execSync(
        `osascript -e "tell application \\"System Events\\" to get title of front window of (first application process whose frontmost is true)"`,
        { timeout: 1500, stdio: ['pipe', 'pipe', 'pipe'] },
      )
        .toString()
        .trim();
    } catch {
      // Some apps don't expose window titles via System Events — ignore
    }

    return { name, windowTitle };
  } catch (err) {
    console.warn('[AppDetector] macOS detection failed:', err);
    return { name: '', windowTitle: '' };
  }
}

/**
 * Returns the name and window title of the focused process on Windows
 * using PowerShell.
 */
function getActiveAppWindows(): { name: string; windowTitle: string } {
  try {
    // Query the foreground window's process name + title in one shot
    const result = execSync(
      `powershell -NoProfile -NonInteractive -Command "` +
        `Add-Type -TypeDefinition @'\n` +
        `using System.Runtime.InteropServices;\n` +
        `public class Win32 {\n` +
        `  [DllImport(\"user32.dll\")] public static extern IntPtr GetForegroundWindow();\n` +
        `  [DllImport(\"user32.dll\")] public static extern int GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);\n` +
        `  [DllImport(\"user32.dll\", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder lpString, int nMaxCount);\n` +
        `}\n` +
        `'@\n` +
        `$hwnd = [Win32]::GetForegroundWindow();\n` +
        `$pid = 0;\n` +
        `[Win32]::GetWindowThreadProcessId($hwnd, [ref]$pid) | Out-Null;\n` +
        `$proc = Get-Process -Id $pid -ErrorAction SilentlyContinue;\n` +
        `$sb = New-Object System.Text.StringBuilder 512;\n` +
        `[Win32]::GetWindowText($hwnd, $sb, 512) | Out-Null;\n` +
        `Write-Output ($proc.Name + \"|\" + $sb.ToString())"`,
      { timeout: 3000, stdio: ['pipe', 'pipe', 'pipe'] },
    )
      .toString()
      .trim();

    const [procName, ...titleParts] = result.split('|');
    return {
      name: (procName || '').trim() + '.exe',
      windowTitle: titleParts.join('|').trim(),
    };
  } catch (err) {
    console.warn('[AppDetector] Windows detection failed:', err);
    return { name: '', windowTitle: '' };
  }
}

// ---- Public API ----------------------------------------------

/**
 * Returns information about the currently focused application.
 * Safe to call on any interval — failures return `unknown`.
 */
export function getActiveApp(): ActiveAppInfo {
  let rawName = '';
  let windowTitle = '';

  if (process.platform === 'darwin') {
    ({ name: rawName, windowTitle } = getActiveAppMac());
  } else if (process.platform === 'win32') {
    ({ name: rawName, windowTitle } = getActiveAppWindows());
  } else {
    // Linux: best-effort via xdotool if available
    try {
      rawName = execSync('xdotool getactivewindow getwindowname', {
        timeout: 1500,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
        .toString()
        .trim();
    } catch {
      rawName = '';
    }
  }

  if (!rawName) {
    return { name: 'unknown', category: 'unknown', windowTitle: '' };
  }

  // Normalise to uppercase for map lookup (Windows exe names vary in case)
  const upperName = rawName.toUpperCase();
  let category: AppCategory = APP_CATEGORY_MAP[upperName] ?? 'unknown';

  // Also try prefix matching for partial exe names
  if (category === 'unknown') {
    for (const [key, cat] of Object.entries(APP_CATEGORY_MAP)) {
      if (upperName.startsWith(key) || key.startsWith(upperName)) {
        category = cat;
        break;
      }
    }
  }

  // Refine using window title heuristics
  category = categorizeByTitle(category, windowTitle);

  return { name: rawName, category, windowTitle };
}

/**
 * Checks whether an app name appears in the exclusion list.
 * Comparison is case-insensitive.
 */
export function isAppExcluded(
  appName: string,
  excludedApps: string[],
): boolean {
  const lower = appName.toLowerCase();
  return excludedApps.some((excluded) =>
    lower.includes(excluded.toLowerCase()),
  );
}
