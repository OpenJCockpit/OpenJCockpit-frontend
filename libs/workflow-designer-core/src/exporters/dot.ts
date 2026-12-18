import type { GroupAnnotation, NoteAnnotation, Workflow, WorkflowNode } from '../schema';
import { ANNOTATION_HEX, classifyNode } from './shapes';

// DOT's own quoting rules: `"` and `\` are the only characters that need escaping inside a quoted label.
function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function nodeLabel(node: WorkflowNode): string {
  const base = node.label ? `${node.label} (${node.type})` : node.id;
  return node.join === 'all' ? `${base}\n(join: all)` : base;
}

function shapeAttr(node: WorkflowNode): string {
  switch (classifyNode(node)) {
    case 'start':
    case 'end':
      return 'oval';
    case 'decision':
      return 'diamond';
    default:
      return 'box';
  }
}

function nodeLine(node: WorkflowNode): string {
  return `${node.id} [shape=${shapeAttr(node)}, label="${escapeText(nodeLabel(node))}"];`;
}

function noteLine(note: NoteAnnotation): string {
  const { fill, fg } = ANNOTATION_HEX[note.color]!;
  return `${note.id} [shape=note, style=filled, fillcolor="${fill}", fontcolor="${fg}", label="${escapeText(`📝 ${note.text}`)}"];`;
}

function edgeLabel(edge: Workflow['edges'][number]): string | undefined {
  if (edge.label !== undefined) return edge.label;
  const port = edge.source.port;
  return port !== undefined && port !== 'out' ? port : undefined;
}

export function toDot(doc: Workflow): string {
  const notes = doc.annotations.filter((a): a is NoteAnnotation => a.kind === 'note');
  const groups = doc.annotations.filter((a): a is GroupAnnotation => a.kind === 'group');

  type Entity = { id: string; decl: string };
  const entities: Entity[] = [
    ...doc.nodes.map((n): Entity => ({ id: n.id, decl: nodeLine(n) })),
    ...notes.map((n): Entity => ({ id: n.id, decl: noteLine(n) })),
  ];

  const groupOf = new Map<string, GroupAnnotation>();
  for (const group of groups) {
    for (const member of group.members) groupOf.set(member, group);
  }

  const lines: string[] = ['digraph workflow {', '  rankdir=LR;'];
  if (entities.length > 0) {
    lines.push('  node [fontname="Helvetica"];', '');
  }

  for (const group of groups) {
    lines.push(
      `  subgraph cluster_${group.id} {`,
      `    label="${escapeText(group.title)}";`,
      '    style=dashed;',
    );
    for (const entity of entities) {
      if (groupOf.get(entity.id) === group) lines.push(`    ${entity.decl}`);
    }
    lines.push('  }');
  }
  for (const entity of entities) {
    if (!groupOf.has(entity.id)) lines.push(`  ${entity.decl}`);
  }

  if (doc.edges.length > 0) {
    lines.push('');
    for (const edge of doc.edges) {
      const label = edgeLabel(edge);
      lines.push(
        `  ${edge.source.node} -> ${edge.target.node}${label !== undefined ? ` [label="${escapeText(label)}"]` : ''};`,
      );
    }
  }

  lines.push('}');
  return lines.join('\n') + '\n';
}
