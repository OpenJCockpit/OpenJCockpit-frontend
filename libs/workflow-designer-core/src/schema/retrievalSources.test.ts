// @vitest-environment node
import { builtInRetrievalSources, getRetrievalSource } from './retrievalSources';

describe('retrieval sources', () => {
  it('have unique ids and non-empty labels', () => {
    const ids = builtInRetrievalSources.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of builtInRetrievalSources) expect(s.label).not.toBe('');
  });

  it('looks up by id', () => {
    expect(getRetrievalSource('knowledge_base')?.label).toBe('Knowledge base');
    expect(getRetrievalSource('nope')).toBeUndefined();
  });
});
