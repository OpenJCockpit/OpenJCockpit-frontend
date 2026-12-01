import type {
  Annotation,
  GroupAnnotation,
  NoteAnnotation,
  Workflow,
  WorkflowNode,
} from '../schema';
import { ANNOTATION_HEX, classifyNode } from './shapes';

const NOTE_TEXT_MAX = 80;

// Mermaid's quoted-text escape for a literal `"` (backslash-escaping isn't supported inside quoted
// node text, so this is the only escape this exporter needs).
function escapeText(text: string): string {
  return text.replace(/"/g, '#quot;');
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function nodeText(node: WorkflowNode): string {
  const base = node.label ? `${node.label} (${node.type})` : node.id;
  const withJoin = node.join === 'all' ? `${base}\n(join: all)` : base;
  return escapeText(withJoin);
}

function nodeDecl(node: WorkflowNode): string {
  const text = nodeText(node);
  switch (classifyNode(node)) {
    case 'start':
    case 'end':
      return `${node.id}(["${text}"])`;
    case 'decision':
      return `${node.id}{{"${text}"}}`;
    default:
      return `${node.id}["${text}"]`;
  }
}

function noteDecl(note: NoteAnnotation): string {
  return `${note.id}(["📝 ${escapeText(truncate(note.text, NOTE_TEXT_MAX))}"])`;
}

function classDefName(kind: 'note' | 'group', color: string): string {
  return `${kind}_${color}`;
}

function edgeLabel(edge: Workflow['edges'][number]): string | undefined {
  if (edge.label !== undefined) return edge.label;
  const port = edge.source.port;
  return port !== undefined && port !== 'out' ? port : undefined;
}

export function toMermaid(doc: Workflow): string {
  const notes = doc.annotations.filter((a): a is NoteAnnotation => a.kind === 'note');
  const groups = doc.annotations.filter((a): a is GroupAnnotation => a.kind === 'group');

  // Combined declaration order: every node, then every note, in each array's own document order.
  type Entity = { id: string; decl: string };
  const entities: Entity[] = [
    ...doc.nodes.map((n): Entity => ({ id: n.id, decl: nodeDecl(n) })),
    ...notes.map((n): Entity => ({ id: n.id, decl: noteDecl(n) })),
  ];

  const groupOf = new Map<string, GroupAnnotation>();
  for (const group of groups) {
    for (const member of group.members) groupOf.set(member, group);
  }

  const hasAnnotations = notes.length > 0 || groups.length > 0;

  const lines: string[] = ['flowchart LR'];

  if (hasAnnotations) {
    for (const note of dedupeByColor(notes, (n) => n.color)) {
      const { fill, fg } = ANNOTATION_HEX[note.color]!;
      lines.push(
        `  classDef ${classDefName('note', note.color)} fill:${fill},stroke:${fg},color:${fg};`,
      );
    }
    for (const group of dedupeByColor(groups, (g) => g.color)) {
      const { fill } = ANNOTATION_HEX[group.color]!;
      lines.push(
        `  classDef ${classDefName('group', group.color)} fill:transparent,stroke:${fill},stroke-dasharray: 4 3;`,
      );
    }
    lines.push('');
  }

  for (const group of groups) {
    lines.push(`  subgraph ${group.id}["${escapeText(group.title)}"]`);
    for (const entity of entities) {
      if (groupOf.get(entity.id) === group) lines.push(`    ${entity.decl}`);
    }
    lines.push('  end');
  }
  for (const entity of entities) {
    if (!groupOf.has(entity.id)) lines.push(`  ${entity.decl}`);
  }

  if (doc.edges.length > 0) {
    lines.push('');
    for (const edge of doc.edges) {
      const label = edgeLabel(edge);
      lines.push(
        `  ${edge.source.node} ${label !== undefined ? `-- "${escapeText(label)}" ` : ''}--> ${edge.target.node}`,
      );
    }
  }

  if (hasAnnotations) {
    lines.push('');
    for (const note of notes) lines.push(`  class ${note.id} ${classDefName('note', note.color)};`);
    for (const group of groups) {
      lines.push(`  class ${group.id} ${classDefName('group', group.color)};`);
    }
  }

  return lines.join('\n') + '\n';
}

/** First occurrence of each distinct color, in input order — keeps the classDef header short. */
function dedupeByColor<T extends Annotation>(items: T[], color: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const c = color(item);
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(item);
  }
  return out;
}
