import { z } from 'zod';

export const SLUG_PATTERN = /^[a-z][a-z0-9_]*$/;

export const slug = z.string().regex(SLUG_PATTERN, 'must match ^[a-z][a-z0-9_]*$');

export const DEFAULT_SOURCE_PORT = 'out';
export const DEFAULT_TARGET_PORT = 'in';

/** The single place where an omitted port is defaulted. */
export function resolvePort(ref: { port?: string }, direction: 'in' | 'out'): string {
  return ref.port ?? (direction === 'out' ? DEFAULT_SOURCE_PORT : DEFAULT_TARGET_PORT);
}
