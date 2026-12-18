// @vitest-environment node
import { rewriteConfigReferences } from './rename';

describe('rewriteConfigReferences', () => {
  it('walks nested objects and arrays and only rewrites strings', () => {
    const config = {
      a: '{{x.y}}',
      n: 3,
      ok: true,
      nil: null,
      list: ['{{x.z}}', { deep: 'v {{x}}' }],
    };
    expect(rewriteConfigReferences(config, 'x', 'w')).toEqual({
      a: '{{w.y}}',
      n: 3,
      ok: true,
      nil: null,
      list: ['{{w.z}}', { deep: 'v {{w}}' }],
    });
  });

  it('keeps identity for unchanged subtrees', () => {
    const untouched = { s: '{{other.y}}' };
    const config = { untouched, changed: { s: '{{x.y}}' } };
    const out = rewriteConfigReferences(config, 'x', 'w');
    expect(out.untouched).toBe(untouched);
    expect(out.changed).not.toBe(config.changed);
    expect(rewriteConfigReferences(untouched, 'x', 'w')).toBe(untouched);
  });
});
