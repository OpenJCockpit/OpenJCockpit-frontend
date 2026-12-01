export interface ShortcutDef {
  /** `Mod` is Cmd on macOS and Ctrl elsewhere. */
  keys: string;
  description: string;
}

/** The single source for the cheat sheet. `useShortcuts` implements these. */
export const SHORTCUTS: ShortcutDef[] = [
  { keys: 'Mod+S', description: 'Save now' },
  { keys: 'Mod+Z', description: 'Undo' },
  { keys: 'Mod+Shift+Z', description: 'Redo' },
  { keys: 'Mod+K', description: 'Search nodes' },
  { keys: 'Mod+A', description: 'Select all nodes' },
  { keys: 'Esc', description: 'Clear selection' },
  { keys: 'Mod+D', description: 'Duplicate selection' },
  { keys: 'Mod+C', description: 'Copy selection' },
  { keys: 'Mod+X', description: 'Cut selection' },
  { keys: 'Mod+G', description: 'Group selection' },
  { keys: 'Mod+Shift+G', description: 'Ungroup' },
  { keys: 'Mod+V', description: 'Paste' },
  { keys: 'Backspace / Delete', description: 'Delete selection' },
  { keys: 'F', description: 'Fit view' },
  { keys: 'Shift+L', description: 'Auto layout' },
  { keys: '?', description: 'Show this list' },
];

let macOverride: boolean | undefined;

/** Test hook: force the platform. Pass undefined to detect again. */
export function setMacOverride(mac: boolean | undefined) {
  macOverride = mac;
}

export function isMac(): boolean {
  if (macOverride !== undefined) return macOverride;
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
}

export function formatKeys(keys: string): string {
  return keys.replace(/\bMod\b/g, isMac() ? '⌘' : 'Ctrl');
}
