import {
  rewriteReferencesMap,
  rewriteVariableReferences,
} from '@openjcockpit/workflow-designer-core';

/** Applies `fn` to every string in `value`. Unchanged subtrees keep their identity. */
function mapStrings(value: unknown, fn: (text: string) => string): unknown {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((v) => {
      const r = mapStrings(v, fn);
      if (r !== v) changed = true;
      return r;
    });
    return changed ? next : value;
  }
  if (value !== null && typeof value === 'object') {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const r = mapStrings(v, fn);
      if (r !== v) changed = true;
      next[k] = r;
    }
    return changed ? next : value;
  }
  return value;
}

/** Rewrites references to `from` in every string of `config`. Unchanged subtrees keep their identity. */
export function rewriteConfigReferences(
  config: Record<string, unknown>,
  from: string,
  to: string,
): Record<string, unknown> {
  return rewriteConfigReferencesMap(config, new Map([[from, to]]));
}

/** Like `rewriteConfigReferences`, renaming several roots simultaneously. */
export function rewriteConfigReferencesMap(
  config: Record<string, unknown>,
  map: ReadonlyMap<string, string>,
): Record<string, unknown> {
  return mapStrings(config, (text) => rewriteReferencesMap(text, map)) as Record<string, unknown>;
}

/** Renames `{{$vars.from}}` to `{{$vars.to}}` in every string of `config`. Unchanged subtrees keep their identity. */
export function rewriteConfigVariableReferences(
  config: Record<string, unknown>,
  from: string,
  to: string,
): Record<string, unknown> {
  return mapStrings(config, (text) => rewriteVariableReferences(text, from, to)) as Record<
    string,
    unknown
  >;
}
