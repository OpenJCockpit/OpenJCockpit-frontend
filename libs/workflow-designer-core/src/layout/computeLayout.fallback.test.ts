// @vitest-environment node
import { DEFAULT_NODE_SIZE } from './buildElkGraph';

describe('computeLayout when ELK omits coordinates', () => {
  afterEach(() => {
    vi.doUnmock('elkjs/lib/elk.bundled.js');
    vi.resetModules();
  });

  it('treats a missing child position as the origin and a missing children list as empty', async () => {
    const layout = vi
      .fn()
      .mockResolvedValueOnce({ children: [{ id: 'a' }, { id: 'b', x: 10, y: 5 }] })
      .mockResolvedValueOnce({});
    vi.doMock('elkjs/lib/elk.bundled.js', () => ({
      default: class {
        layout = layout;
      },
    }));
    const { computeLayout } = await import('./computeLayout');
    const node = (id: string) => ({ id, ...DEFAULT_NODE_SIZE, inPorts: [], outPorts: [] });

    expect(await computeLayout({ nodes: [node('a'), node('b')], edges: [] })).toEqual({
      a: { x: 0, y: 0 },
      b: { x: 10, y: 5 },
    });
    expect(await computeLayout({ nodes: [node('a')], edges: [] })).toEqual({});
  });
});
