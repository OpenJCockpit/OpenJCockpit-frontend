// @vitest-environment node
import { NODE_TYPE_MIME, getDraggedEntry, setDraggedEntry } from './dnd';

function fakeDataTransfer() {
  const data = new Map<string, string>();
  return {
    effectAllowed: 'uninitialized',
    setData: (k: string, v: string) => void data.set(k, v),
    getData: (k: string) => data.get(k) ?? '',
    get types() {
      return [...data.keys()];
    },
  } as unknown as DataTransfer;
}

describe('dnd helpers', () => {
  it('round-trips an entry with a variant', () => {
    const dt = fakeDataTransfer();
    setDraggedEntry(dt, { type: 'jev', variant: 'choice' });
    expect(dt.types).toContain(NODE_TYPE_MIME);
    expect(dt.effectAllowed).toBe('move');
    expect(getDraggedEntry(dt)).toEqual({ type: 'jev', variant: 'choice' });
  });

  it('round-trips an entry without a variant', () => {
    const dt = fakeDataTransfer();
    setDraggedEntry(dt, { type: 'llm' });
    expect(getDraggedEntry(dt)).toEqual({ type: 'llm' });
  });

  it('returns undefined for missing, empty or malformed payloads', () => {
    const dt = fakeDataTransfer();
    expect(getDraggedEntry(dt)).toBeUndefined();
    for (const bad of ['', '{nope', 'null', '"llm"', '{}', '{"type":1}']) {
      dt.setData(NODE_TYPE_MIME, bad);
      expect(getDraggedEntry(dt)).toBeUndefined();
    }
  });
});
