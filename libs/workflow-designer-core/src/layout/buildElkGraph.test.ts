// @vitest-environment node
import { buildElkGraph } from './buildElkGraph';

const node = (id: string, inPorts: string[], outPorts: string[]) => ({
  id,
  width: 100,
  height: 40,
  inPorts,
  outPorts,
});

describe('buildElkGraph', () => {
  it('emits ports in order with sides and indices', () => {
    const g = buildElkGraph({ nodes: [node('c', ['in'], ['true', 'false'])], edges: [] });
    const ports = g.children![0]!.ports!;
    expect(
      ports.map((p) => [
        p.id,
        p.layoutOptions!['elk.port.side'],
        p.layoutOptions!['elk.port.index'],
      ]),
    ).toEqual([
      ['c:in:in', 'WEST', '0'],
      ['c:out:true', 'EAST', '0'],
      ['c:out:false', 'EAST', '1'],
    ]);
    expect(g.children![0]!.layoutOptions!['elk.portConstraints']).toBe('FIXED_ORDER');
  });

  it('skips dangling edges and missing ports without throwing', () => {
    const g = buildElkGraph({
      nodes: [node('a', [], ['out']), node('b', ['in'], [])],
      edges: [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'a', target: 'gone' },
        { id: 'e3', source: 'a', sourceHandle: 'nope', target: 'b' },
      ],
    });
    expect(g.edges!.map((e) => e.id)).toEqual(['e1']);
  });
});
