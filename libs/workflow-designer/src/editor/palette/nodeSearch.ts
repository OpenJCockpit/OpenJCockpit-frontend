import { isWorkflowNode, nodeLabelOf, type AppNode } from '@openjcockpit/workflow-designer-core';
import { registry } from '../../registry';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { annotationLabel, nodeTypeLabel } from '../../labels';

export const MAX_RESULTS = 50;

export interface SearchDoc {
  id: string;
  label?: string;
  type: string;
  typeLabel: string;
  summary: string;
  /** Templated text fields, newline separated. Lowest weight. */
  text: string;
  level?: 'error' | 'warning';
}

export interface SearchHit {
  id: string;
  score: number;
  /** Character ranges `[start, end)` matched in `field`. */
  ranges: Array<[number, number]>;
  field: 'id' | 'label' | 'type' | 'text';
}

export function buildSearchDocs(nodes: AppNode[], issues: ValidationIssue[]): SearchDoc[] {
  const levels = new Map<string, 'error' | 'warning'>();
  for (const issue of issues) {
    if (issue.nodeId === undefined) continue;
    if (issue.level === 'error') levels.set(issue.nodeId, 'error');
    else if (!levels.has(issue.nodeId)) levels.set(issue.nodeId, 'warning');
  }

  return nodes.map((n) => {
    const level = levels.get(n.id);
    if (!isWorkflowNode(n)) {
      const a = n.data.annotation;
      // A note is found by its text, a group by its title.
      return {
        id: n.id,
        ...(a.kind === 'group' && { label: nodeLabelOf(n) }),
        type: a.kind,
        typeLabel: annotationLabel(a.kind, a.kind === 'group' ? 'Group' : 'Note'),
        summary: '',
        text: a.kind === 'note' ? a.text : '',
      };
    }
    const type = n.type ?? '';
    const entry = registry.get(type);
    let text = '';
    if (entry) {
      const parsed = entry.def.configSchema.safeParse(n.data.config);
      if (parsed.success) {
        text = entry.def
          .templatedFields(parsed.data)
          .map((f) => f.value)
          .join('\n');
      }
    }
    return {
      id: n.id,
      ...(n.data.label !== undefined && { label: n.data.label }),
      type,
      typeLabel: entry ? nodeTypeLabel(entry.def.type, entry.def.label) : type,
      summary: entry?.summary(n.data.config) ?? '',
      text,
      ...(level && { level }),
    };
  });
}

interface Query {
  terms: string[];
  level?: 'error' | 'warning';
  type?: string;
}

function parseQuery(query: string): Query {
  const out: Query = { terms: [] };
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    if (word === 'is:error') out.level = 'error';
    else if (word === 'is:warning') out.level = 'warning';
    else if (word.startsWith('type:') && word.length > 5) out.type = word.slice(5);
    else out.terms.push(word);
  }
  return out;
}

interface Match {
  score: number;
  ranges: Array<[number, number]>;
}

const isWordChar = (c: string) => /[a-z0-9]/i.test(c);

/** exact 100 > prefix 80 > word start 60 > substring 45 > subsequence 20. `text` is matched case-insensitively. */
function matchTerm(term: string, text: string): Match | undefined {
  const hay = text.toLowerCase();
  if (hay === term) return { score: 100, ranges: [[0, term.length]] };
  if (hay.startsWith(term)) return { score: 80, ranges: [[0, term.length]] };
  for (let i = hay.indexOf(term); i !== -1; i = hay.indexOf(term, i + 1)) {
    const boundary =
      !isWordChar(hay.charAt(i - 1)) ||
      (text.charAt(i) !== text.charAt(i).toLowerCase() &&
        text.charAt(i - 1) === text.charAt(i - 1).toLowerCase());
    if (boundary) return { score: 60, ranges: [[i, i + term.length]] };
  }
  const at = hay.indexOf(term);
  if (at !== -1) return { score: 45, ranges: [[at, at + term.length]] };

  const ranges: Array<[number, number]> = [];
  let from = 0;
  for (const ch of term) {
    const i = hay.indexOf(ch, from);
    if (i === -1) return undefined;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else ranges.push([i, i + 1]);
    from = i + 1;
  }
  return { score: 20, ranges };
}

const WEIGHTS = { id: 1, label: 1, type: 0.6, text: 0.3 } as const;

function fieldsOf(doc: SearchDoc): Array<[SearchHit['field'], string]> {
  const fields: Array<[SearchHit['field'], string]> = [['id', doc.id]];
  if (doc.label !== undefined) fields.push(['label', doc.label]);
  fields.push(['type', doc.typeLabel], ['type', doc.type]);
  if (doc.summary !== '') fields.push(['text', doc.summary]);
  if (doc.text !== '') fields.push(['text', doc.text]);
  return fields;
}

function scoreDoc(terms: string[], doc: SearchDoc): SearchHit | undefined {
  const fields = fieldsOf(doc);
  let total = 0;
  let best: SearchHit | undefined;
  for (const term of terms) {
    let top:
      { score: number; field: SearchHit['field']; ranges: Array<[number, number]> } | undefined;
    for (const [field, value] of fields) {
      const m = matchTerm(term, value);
      if (!m) continue;
      // A long field is a weaker signal than a short one.
      const score = m.score * WEIGHTS[field] - Math.min(value.length, 200) / 200;
      if (!top || score > top.score) top = { score, field, ranges: m.ranges };
    }
    if (!top) return undefined; // every term must match somewhere
    total += top.score;
    if (!best) best = { id: doc.id, score: 0, field: top.field, ranges: top.ranges };
  }
  return best && { ...best, score: total };
}

/**
 * Filters and ranks `docs`. Free-text terms must all match; `is:error`, `is:warning` and `type:x` narrow the set.
 * With no free text every remaining node is listed, errors first, then in document order. Capped at MAX_RESULTS.
 */
export function searchNodes(query: string, docs: SearchDoc[]): SearchHit[] {
  const q = parseQuery(query);
  const pool = docs.filter(
    (d) =>
      (q.level === undefined || d.level === q.level) &&
      (q.type === undefined ||
        d.type.toLowerCase().includes(q.type) ||
        d.typeLabel.toLowerCase().includes(q.type)),
  );

  if (q.terms.length === 0) {
    const errors = pool.filter((d) => d.level === 'error');
    const rest = pool.filter((d) => d.level !== 'error');
    return [...errors, ...rest]
      .slice(0, MAX_RESULTS)
      .map((d) => ({ id: d.id, score: 0, ranges: [], field: 'id' }));
  }

  const hits: Array<{ hit: SearchHit; index: number }> = [];
  pool.forEach((doc, index) => {
    const hit = scoreDoc(q.terms, doc);
    if (hit) hits.push({ hit, index });
  });
  hits.sort((a, b) => b.hit.score - a.hit.score || a.index - b.index);
  return hits.slice(0, MAX_RESULTS).map((h) => h.hit);
}
