# WorkFlow AI — P0a Alpha

Intelligent Desktop Work Optimization Assistant for bookkeeping and financial professionals.

WorkFlow AI watches your screen, understands what you're doing in Excel, QuickBooks, and other applications, and provides real-time AI-powered suggestions, formula help, and workflow optimization — all through a floating overlay panel.

---

## Prerequisites

Before you begin, make sure you have these installed:

- **Node.js 20+** — [Download](https://nodejs.org/)
- **npm 10+** (comes with Node.js)
- **Git** (optional, for cloning)
- **Claude API Key** — Get one at [console.anthropic.com](https://console.anthropic.com/)

### Platform-Specific Requirements

**Windows:**
- Windows 10 or later
- No additional dependencies needed

**macOS:**
- macOS 12 (Monterey) or later
- You'll be prompted to grant **Screen Recording** permission on first launch (System Settings → Privacy & Security → Screen Recording)

---

## Quick Start

### 1. Install dependencies

```bash
cd workflow-ai
npm install
```

### 2. Run in development mode

This starts the TypeScript compiler (watching) and Vite dev server simultaneously:

```bash
npm run dev
```

Then in a separate terminal, start the Electron app:

```bash
npm start
```

The app will open as a floating overlay in the top-right corner of your screen.

### 3. First-run setup

On first launch, you'll see the onboarding wizard:

1. **Welcome** — overview of what WorkFlow AI does and its privacy commitment
2. **API Key** — paste your Claude API key and click "Test Key" to verify
3. **Excluded Apps** — select any apps you want to exclude from monitoring (password managers, messaging apps are pre-selected)
4. **Ready** — click "Start Monitoring" to begin

---

## How It Works

1. **Screen Capture** — Every 10 seconds (configurable), WorkFlow AI captures a screenshot of your active window
2. **Change Detection** — A pixel-sampling algorithm compares consecutive captures. If the screen hasn't changed meaningfully, it skips the API call (saving you money)
3. **AI Analysis** — Changed screenshots are sent to Claude's vision API with context-aware prompts tuned for your active application
4. **Suggestions** — Claude's analysis is parsed into actionable suggestion cards that appear in the overlay panel
5. **Chat** — You can ask questions about what's on your screen at any time via the chat interface

### What it monitors (P0a — Alpha scope)

| Application | What it helps with |
|---|---|
| **Excel / Google Sheets** | Formula suggestions (XLOOKUP, pivot tables), error detection, data validation tips |
| **QuickBooks** | Transaction categorization, duplicate detection, reconciliation assistance |
| **Browsers** | Research efficiency, form filling tips, relevant resource identification |
| **General** | Keyboard shortcuts, workflow optimization tips |

### What it does NOT do

- Does not type, click, or take any actions on your behalf
- Does not store screenshots on disk — all image data stays in memory and is discarded after analysis
- Does not send data to anyone except Anthropic's Claude API (which does not use your data for training)
- Does not work in the background when paused — monitoring is fully off

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+M` (Win) / `Cmd+Shift+M` (Mac) | Toggle monitoring on/off |
| `Ctrl+Shift+Space` (Win) / `Cmd+Shift+Space` (Mac) | Open chat panel |

---

## Project Structure

```
workflow-ai/
├── src/
│   ├── main/                  # Electron main process
│   │   ├── index.ts           # App entry: window, tray, shortcuts, lifecycle
│   │   ├── capture-engine.ts  # Screen capture with adaptive loop & change detection
│   │   ├── claude-api.ts      # Claude vision API integration & streaming chat
│   │   ├── app-detector.ts    # Active application detection (Win/Mac/Linux)
│   │   ├── database.ts        # SQLite local storage (sessions, suggestions, settings)
│   │   └── ipc-handlers.ts    # IPC bridge between main and renderer
│   ├── preload/
│   │   └── preload.ts         # contextBridge API exposed to renderer
│   ├── renderer/              # React UI (overlay panel)
│   │   ├── App.tsx            # Root component with view routing
│   │   ├── main.tsx           # React entry point
│   │   ├── index.html         # Vite HTML entry
│   │   ├── components/        # UI components
│   │   │   ├── CompactOverlay.tsx    # Small floating status pill
│   │   │   ├── ExpandedPanel.tsx     # Full overlay panel with tabs
│   │   │   ├── SuggestionCard.tsx    # Individual suggestion display
│   │   │   ├── SuggestionsList.tsx   # Suggestions tab content
│   │   │   ├── ChatPanel.tsx         # Chat tab with streaming responses
│   │   │   ├── SessionPanel.tsx      # Session stats and app usage
│   │   │   ├── StatusBar.tsx         # Bottom status strip
│   │   │   └── MarkdownRenderer.tsx  # Zero-dependency markdown renderer
│   │   ├── hooks/
│   │   │   └── useWorkflowAI.ts     # React hook wrapping all IPC calls
│   │   ├── pages/
│   │   │   ├── Onboarding.tsx       # First-run setup wizard
│   │   │   └── Settings.tsx         # Full settings panel
│   │   ├── styles/
│   │   │   └── globals.css          # Tailwind + glassmorphism + custom styles
│   │   └── window.d.ts             # TypeScript declarations for window.workflowAI
│   └── shared/
│       └── types.ts           # Shared type definitions and IPC channel constants
├── assets/                    # App icons (tray, dock, installer)
├── package.json
├── tsconfig.main.json         # TypeScript config for main process
├── tsconfig.json              # TypeScript config for renderer
├── vite.config.ts             # Vite config for React renderer
├── tailwind.config.js         # Tailwind CSS configuration
└── postcss.config.js          # PostCSS configuration
```

---

## Build Commands

| Command | Description |
|---|---|
| `npm run dev` | Start TypeScript watch + Vite dev server |
| `npm start` | Launch the Electron app (run after `npm run dev` or `npm run build`) |
| `npm run build` | Build both main process and renderer for production |
| `npm run build:main` | Build only the main process TypeScript |
| `npm run build:renderer` | Build only the Vite/React renderer |
| `npm run package:win` | Package as Windows .exe installer (via electron-builder) |
| `npm run package:mac` | Package as macOS .dmg (via electron-builder) |

---

## Packaging for Distribution

To create a distributable installer:

```bash
# Build everything first
npm run build

# Package for Windows
npm run package:win

# Package for macOS
npm run package:mac
```

The installer will be created in the `release/` directory.

### App Icons

Before packaging, add your app icons to the `assets/` directory:

- `icon.ico` — Windows app icon (256x256 recommended)
- `icon.icns` — macOS app icon
- `tray-icon.png` — System tray icon (16x16 or 32x32, PNG)
- `tray-icon-mac.png` — macOS tray template image (16x16, monochrome PNG)

---

## Configuration

All settings are accessible from the Settings panel (right-click the tray icon → Settings):

| Setting | Default | Description |
|---|---|---|
| Capture Interval | 10 seconds | How often to capture the screen (5s, 10s, 15s, 30s, 60s) |
| Claude Model | Haiku | Which Claude model to use (Haiku = cheapest, Sonnet = smarter) |
| Monthly Budget | $50 | Maximum API spend per month (0 = unlimited) |
| Excluded Apps | Password managers, messaging | Apps that are never monitored |
| Working Hours | Disabled | Auto-pause monitoring outside set hours |
| Data Retention | 30 days | How long to keep session metadata (7-90 days) |

---

## API Cost Estimates

Using Claude Haiku (default, recommended for cost):

| Capture Interval | Est. API Calls/Day (8hr) | Est. Daily Cost | Est. Monthly Cost |
|---|---|---|---|
| 5 seconds | ~5,760 (with throttling: ~500) | $0.50-1.50 | $10-30 |
| 10 seconds (default) | ~2,880 (with throttling: ~300) | $0.30-0.90 | $6-18 |
| 30 seconds | ~960 (with throttling: ~150) | $0.15-0.45 | $3-9 |
| 60 seconds | ~480 (with throttling: ~100) | $0.10-0.30 | $2-6 |

**Note:** The adaptive change detection typically reduces actual API calls by 60-80%, since static screens (reading, thinking, idle) are skipped entirely.

---

## Security & Privacy

- **No screenshots saved to disk** — all image data stays in volatile memory
- **No data shared** — only Anthropic's Claude API sees your screen data (they don't use it for training)
- **Local-first storage** — session metadata, suggestions, and chat history stored in a local SQLite database
- **Excluded apps** — password managers, messaging apps, and banking sites are pre-excluded
- **One-click pause** — instantly stop all monitoring with `Ctrl+Shift+M`
- **Visible status indicator** — the overlay pill always shows whether monitoring is active, paused, or off

---

## Troubleshooting

### "No screen sources found" error
- **macOS:** Grant Screen Recording permission in System Settings → Privacy & Security → Screen Recording → Enable WorkFlow AI
- **Windows:** Run the app as Administrator if screen capture fails

### API key not working
- Verify your key at [console.anthropic.com](https://console.anthropic.com/)
- Make sure you have credits on your Anthropic account
- Use the "Test Key" button in Settings to validate

### High memory usage
- Check your capture interval — shorter intervals use more memory
- The app targets <500MB RAM; if it exceeds this, try increasing the capture interval to 30s or 60s
- Restart the app to clear the in-memory buffer

### Overlay not visible
- Check if the app is minimized to the system tray
- Double-click the tray icon to show the overlay
- Try `Ctrl+Shift+Space` to open the chat panel

---

## Tech Stack

| Component | Technology |
|---|---|
| Desktop Framework | Electron 34 |
| Language | TypeScript (strict mode) |
| Frontend | React 19 + Tailwind CSS |
| State Management | React hooks + IPC |
| Build Tool | Vite 6 |
| Local Database | SQLite via better-sqlite3 |
| AI | Anthropic Claude API (Haiku/Sonnet) |
| Packaging | electron-builder |

---

## License

Proprietary — Scalable Bookkeeping. All rights reserved.
