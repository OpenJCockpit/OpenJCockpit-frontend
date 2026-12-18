export type ShortcutId =
  | 'undo'
  | 'redo'
  | 'search'
  | 'selectAll'
  | 'clear'
  | 'duplicate'
  | 'copy'
  | 'cut'
  | 'group'
  | 'ungroup'
  | 'paste'
  | 'delete'
  | 'fit'
  | 'layout'
  | 'help';

export interface ShortcutDef {
  /** `Mod` is Cmd on macOS and Ctrl elsewhere. */
  keys: string;
  id: ShortcutId;
}

/** The single source for the cheat sheet. `useShortcuts` implements these. */
export const SHORTCUTS: ShortcutDef[] = [
  { keys: 'Mod+Z', id: 'undo' },
  { keys: 'Mod+Shift+Z', id: 'redo' },
  { keys: 'Mod+K', id: 'search' },
  { keys: 'Mod+A', id: 'selectAll' },
  { keys: 'Esc', id: 'clear' },
  { keys: 'Mod+D', id: 'duplicate' },
  { keys: 'Mod+C', id: 'copy' },
  { keys: 'Mod+X', id: 'cut' },
  { keys: 'Mod+G', id: 'group' },
  { keys: 'Mod+Shift+G', id: 'ungroup' },
  { keys: 'Mod+V', id: 'paste' },
  { keys: 'Backspace / Delete', id: 'delete' },
  { keys: 'F', id: 'fit' },
  { keys: 'Shift+L', id: 'layout' },
  { keys: '?', id: 'help' },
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
