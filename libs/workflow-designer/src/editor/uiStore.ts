import { create } from 'zustand';

import type { BootNotice } from '../persistence';

const PREFS_KEY = 'wfd:ui-prefs';

export const MINIMAP_POSITIONS = ['bottom-right', 'bottom-left'] as const;
export type MinimapPosition = (typeof MINIMAP_POSITIONS)[number];

interface Prefs {
  snapToGrid: boolean;
  minimapVisible: boolean;
  minimapPosition: MinimapPosition;
}

const DEFAULT_PREFS: Prefs = { snapToGrid: true, minimapVisible: true, minimapPosition: 'bottom-right' };

/** Reads persisted preferences. Storage can be missing, blocked or corrupt, so every failure (or bad field) falls back to its default. */
function loadPrefs(): Prefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
    if (raw === null || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    const p = raw as Record<string, unknown>;
    return {
      snapToGrid: typeof p.snapToGrid === 'boolean' ? p.snapToGrid : DEFAULT_PREFS.snapToGrid,
      minimapVisible: typeof p.minimapVisible === 'boolean' ? p.minimapVisible : DEFAULT_PREFS.minimapVisible,
      minimapPosition: MINIMAP_POSITIONS.includes(p.minimapPosition as MinimapPosition)
        ? (p.minimapPosition as MinimapPosition)
        : DEFAULT_PREFS.minimapPosition,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences are a convenience; losing them is fine.
  }
}

/** UI-only state. Separate from the workflow store so it never touches `dirty` or validation. */
interface UiState {
  problemsOpen: boolean;
  setProblemsOpen(open: boolean): void;

  workflowsOpen: boolean;
  setWorkflowsOpen(open: boolean): void;

  shortcutsOpen: boolean;
  setShortcutsOpen(open: boolean): void;

  variablesOpen: boolean;
  setVariablesOpen(open: boolean): void;

  searchOpen: boolean;
  setSearchOpen(open: boolean): void;

  snapToGrid: boolean;
  setSnapToGrid(on: boolean): void;

  minimapVisible: boolean;
  setMinimapVisible(on: boolean): void;
  minimapPosition: MinimapPosition;
  setMinimapPosition(position: MinimapPosition): void;

  layoutError: string | undefined;
  setLayoutError(message: string | undefined): void;

  bootNotice: BootNotice | undefined;
  setBootNotice(notice: BootNotice | undefined): void;

  contextMenu: ContextMenuState | undefined;
  openContextMenu(menu: ContextMenuState): void;
  closeContextMenu(): void;

  /** A transient message. A new one replaces the current one and restarts the timer. */
  notice: { id: number; text: string } | undefined;
  showNotice(text: string): void;
  clearNotice(): void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  target: { kind: 'node' | 'edge' | 'pane'; id?: string };
}

export const NOTICE_MS = 4000;
let noticeId = 0;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

function setPref(set: (p: Partial<Prefs>) => void, patch: Partial<Prefs>) {
  const { snapToGrid, minimapVisible, minimapPosition } = { ...useUiStore.getState(), ...patch };
  savePrefs({ snapToGrid, minimapVisible, minimapPosition });
  set(patch);
}

export const useUiStore = create<UiState>()((set) => ({
  problemsOpen: false,
  setProblemsOpen: (problemsOpen) => set({ problemsOpen }),

  workflowsOpen: false,
  setWorkflowsOpen: (workflowsOpen) => set({ workflowsOpen }),

  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),

  variablesOpen: false,
  setVariablesOpen: (variablesOpen) => set({ variablesOpen }),

  searchOpen: false,
  setSearchOpen: (searchOpen) => set({ searchOpen }),

  ...loadPrefs(),
  setSnapToGrid: (snapToGrid) => setPref(set, { snapToGrid }),
  setMinimapVisible: (minimapVisible) => setPref(set, { minimapVisible }),
  setMinimapPosition: (minimapPosition) => setPref(set, { minimapPosition }),

  layoutError: undefined,
  setLayoutError: (layoutError) => set({ layoutError }),

  bootNotice: undefined,
  setBootNotice: (bootNotice) => set({ bootNotice }),

  contextMenu: undefined,
  openContextMenu: (contextMenu) => set({ contextMenu }),
  closeContextMenu: () => set({ contextMenu: undefined }),

  notice: undefined,
  showNotice: (text) => {
    clearTimeout(noticeTimer);
    const id = ++noticeId;
    set({ notice: { id, text } });
    noticeTimer = setTimeout(() => {
      if (useUiStore.getState().notice?.id === id) set({ notice: undefined });
    }, NOTICE_MS);
  },
  clearNotice: () => {
    clearTimeout(noticeTimer);
    set({ notice: undefined });
  },
}));

/** Re-reads persisted preferences into the store. Exposed for tests that simulate a reload. */
export function reloadPrefs() {
  useUiStore.setState(loadPrefs());
}
