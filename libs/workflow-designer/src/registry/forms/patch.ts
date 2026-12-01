/** Applies a top-level patch to a raw config. A key set to `undefined` is removed; unknown keys are kept. */
export function mergeConfigPatch(
  raw: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...raw };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next;
}

export type NumberInput = { ok: true; value: number | undefined } | { ok: false };

/** '' means "no value". Anything that is not a finite number is rejected. */
export function parseNumberInput(text: string): NumberInput {
  if (text === '') return { ok: true, value: undefined };
  if (text.trim() === '') return { ok: false };
  const value = Number(text);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false };
}

/** Copy of `obj` with `key` set, or removed when `value` is undefined. */
export function setKey<T extends object>(obj: T, key: string, value: unknown): T {
  const next = { ...(obj as Record<string, unknown>) };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next as T;
}

/** `prefix<n>` with the smallest n >= 1 not in `existing`. */
export function nextName(prefix: string, existing: string[]): string {
  const taken = new Set(existing);
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}
