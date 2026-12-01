import { defaultMatchesType, type VariableType } from '@openjcockpit/workflow-designer-core';

/**
 * Carries a default over to a new type when it still fits: "5" becomes 5, 5 becomes "5". Returns
 * undefined when it does not (the caller drops the default).
 */
export function coerceDefault(value: unknown, type: VariableType): unknown {
  if (value === undefined) return undefined;
  if (defaultMatchesType(type, value)) return value;
  switch (type) {
    case 'string':
      return typeof value === 'number' || typeof value === 'boolean' ? String(value) : undefined;
    case 'number': {
      if (typeof value !== 'string' || value.trim() === '') return undefined;
      const n = Number(value);
      return Number.isFinite(n) ? n : undefined;
    }
    default:
      // boolean: `json` never gets here, because any value is already a match for it.
      return value === 'true' ? true : value === 'false' ? false : undefined;
  }
}

/** First `varN` not in `taken`. */
export function nextVariableName(taken: Iterable<string>): string {
  const names = new Set(taken);
  let n = 1;
  while (names.has(`var${n}`)) n++;
  return `var${n}`;
}
