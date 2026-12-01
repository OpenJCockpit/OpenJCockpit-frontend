import type { ElkNode } from 'elkjs/lib/elk-api';

export const DEFAULT_NODE_SIZE = { width: 180, height: 60 };

export interface LayoutInput {
  nodes: Array<{
    id: string;
    width: number;
    height: number;
    /** Output port ids in visual order, top to bottom. */
    outPorts: string[];
    inPorts: string[];
  }>;
  edges: Array<{
    id: string;
    source: string;
    sourceHandle?: string | null;
    target: string;
    targetHandle?: string | null;
  }>;
}

export const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
  'elk.spacing.nodeNode': '40',
  'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.randomSeed': '1',
  'elk.separateConnectedComponents': 'true',
  'elk.spacing.componentComponent': '80',
};

const portKey = (nodeId: string, side: 'in' | 'out', port: string) => `${nodeId}:${side}:${port}`;

/** Workflow nodes, edges and sizes to an ELK graph. Edges to missing nodes or ports are skipped. */
export function buildElkGraph(input: LayoutInput): ElkNode {
  const ports = new Set<string>();
  const children: ElkNode[] = input.nodes.map((n) => {
    const elkPorts = [
      ...n.inPorts.map((p, i) => ({
        id: portKey(n.id, 'in', p),
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'WEST', 'elk.port.index': String(i) },
      })),
      ...n.outPorts.map((p, i) => ({
        id: portKey(n.id, 'out', p),
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': 'EAST', 'elk.port.index': String(i) },
      })),
    ];
    for (const p of elkPorts) ports.add(p.id);
    return {
      id: n.id,
      width: n.width,
      height: n.height,
      layoutOptions: { 'elk.portConstraints': 'FIXED_ORDER' },
      ports: elkPorts,
    };
  });

  const ids = new Set(input.nodes.map((n) => n.id));
  const edges = input.edges.flatMap((e) => {
    if (!ids.has(e.source) || !ids.has(e.target)) return [];
    const source = portKey(e.source, 'out', e.sourceHandle ?? 'out');
    const target = portKey(e.target, 'in', e.targetHandle ?? 'in');
    if (!ports.has(source) || !ports.has(target)) return [];
    return [{ id: e.id, sources: [source], targets: [target] }];
  });

  return { id: 'root', layoutOptions: ELK_OPTIONS, children, edges };
}
