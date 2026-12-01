// @vitest-environment node
import { builtInProviders, getProvider } from './providers';

describe('providers', () => {
  it('have unique ids and models', () => {
    const ids = builtInProviders.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of builtInProviders) {
      expect(p.models.length).toBeGreaterThan(0);
      expect(new Set(p.models.map((m) => m.id)).size).toBe(p.models.length);
    }
  });

  it('looks up by id', () => {
    expect(getProvider('anthropic')?.models.map((m) => m.id)).toContain('claude-sonnet-5');
    expect(getProvider('nope')).toBeUndefined();
  });
});
