import { formatKeys, isMac, setMacOverride } from './shortcuts';

afterEach(() => {
  setMacOverride(undefined);
  vi.restoreAllMocks();
});

describe('platform keys', () => {
  it('detects macOS from the platform and shows Cmd for Mod', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    expect(isMac()).toBe(true);
    expect(formatKeys('Mod+Shift+Z')).toBe('⌘+Shift+Z');
  });

  it('shows Ctrl elsewhere', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64');
    expect(isMac()).toBe(false);
    expect(formatKeys('Mod+K')).toBe('Ctrl+K');
  });

  it('lets a test force the platform', () => {
    setMacOverride(true);
    expect(isMac()).toBe(true);
  });
});
