export interface Reference {
  raw: string; // '{{jev1.urgency.choice}}'
  root: string; // a node id ('jev1', 'input', ...) or '$vars'
  segments: string[]; // ['urgency', 'choice']
}

export interface ReferenceError {
  raw: string;
  kind: 'unterminated' | 'empty' | 'invalid';
  /** The text between the braces, for `invalid` and `empty`. */
  body?: string;
  message: string;
}

export const VARS_ROOT = '$vars';

// root ( "." segment )*, where root is $vars or a slug and segment is an identifier or digits.
const PATH = /^(\$vars|[a-z][a-z0-9_]*)((?:\.(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+))*)$/;

/**
 * Finds every `{{ path }}` in `text`. `\{{` is an escape and yields nothing. Malformed bodies and
 * unterminated `{{` become error entries, never exceptions.
 */
export function parseReferences(text: string): { refs: Reference[]; errors: ReferenceError[] } {
  const refs: Reference[] = [];
  const errors: ReferenceError[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{{', i);
    if (open === -1) break;
    if (open > 0 && text[open - 1] === '\\') {
      i = open + 2;
      continue;
    }
    const close = text.indexOf('}}', open + 2);
    if (close === -1) {
      errors.push({ raw: text.slice(open), kind: 'unterminated', message: 'Unterminated "{{".' });
      break;
    }
    const raw = text.slice(open, close + 2);
    const body = text.slice(open + 2, close).trim();
    const match = PATH.exec(body);
    if (match) {
      refs.push({ raw, root: match[1]!, segments: match[2] ? match[2].slice(1).split('.') : [] });
    } else {
      errors.push({
        raw,
        kind: body === '' ? 'empty' : 'invalid',
        body,
        message:
          body === ''
            ? 'Empty reference.'
            : `Invalid reference "${body}": expected root.segment.segment.`,
      });
    }
    i = close + 2;
  }
  return { refs, errors };
}

/**
 * Scans like `parseReferences` and lets `edit` replace one span inside each well-formed reference.
 * `edit` gets the parsed path and the offset of its root within `body` and returns the span to replace
 * (`at`/`length` relative to `body`) and its new text. Returns `text` itself when nothing changed.
 */
function rewriteWith(
  text: string,
  edit: (
    match: RegExpExecArray,
    rootAt: number,
  ) => { at: number; length: number; to: string } | undefined,
): string {
  let out = '';
  let last = 0;
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{{', i);
    if (open === -1) break;
    if (open > 0 && text[open - 1] === '\\') {
      i = open + 2;
      continue;
    }
    const close = text.indexOf('}}', open + 2);
    if (close === -1) break;
    const body = text.slice(open + 2, close);
    const match = PATH.exec(body.trim());
    const change = match && edit(match, body.indexOf(match[1]!));
    if (change) {
      const start = open + 2 + change.at;
      out += text.slice(last, start) + change.to;
      last = start + change.length;
    }
    i = close + 2;
  }
  return last === 0 ? text : out + text.slice(last);
}

/**
 * Renames the root of every well-formed reference whose root is a key of `map`, all at once (so
 * chains like a->b, b->c work). Whitespace, segments, escapes, malformed references and other roots
 * are untouched. Returns `text` itself when nothing changed.
 */
export function rewriteReferencesMap(text: string, map: ReadonlyMap<string, string>): string {
  return rewriteWith(text, (match, rootAt) => {
    const to = map.get(match[1]!);
    return to !== undefined && to !== match[1]
      ? { at: rootAt, length: match[1]!.length, to }
      : undefined;
  });
}

/**
 * Renames `{{$vars.from...}}` to `{{$vars.to...}}`. Other roots and later segments are untouched.
 * Returns `text` itself when nothing changed.
 */
export function rewriteVariableReferences(text: string, from: string, to: string): string {
  if (from === to) return text;
  return rewriteWith(text, (match, rootAt) => {
    if (match[1] !== VARS_ROOT || !match[2]!.startsWith(`.${from}`)) return undefined;
    const first = match[2]!.slice(1).split('.')[0]!;
    return first === from
      ? { at: rootAt + VARS_ROOT.length + 1, length: from.length, to }
      : undefined;
  });
}

/** Renames the root of every well-formed reference whose root equals `from`. */
export function rewriteReferences(text: string, from: string, to: string): string {
  return rewriteReferencesMap(text, new Map([[from, to]]));
}
