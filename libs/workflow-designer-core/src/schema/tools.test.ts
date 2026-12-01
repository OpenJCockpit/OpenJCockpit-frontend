// @vitest-environment node
import { builtInTools, getTool } from './tools';

describe('tools', () => {
  it('have unique ids', () => {
    const ids = builtInTools.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('looks up by id', () => {
    expect(getTool('search_kb')?.parameters).toEqual([
      { name: 'query', type: 'string', required: true },
    ]);
    expect(getTool('nope')).toBeUndefined();
  });
});
