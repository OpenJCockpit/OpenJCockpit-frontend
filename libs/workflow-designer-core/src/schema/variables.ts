import type { Workflow } from './workflow';

export type Variable = Workflow['variables'][number];
export type VariableType = Variable['type'];

/** Whether `value` is an acceptable default for `type`. `json` accepts anything. */
export function defaultMatchesType(type: VariableType, value: unknown): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'json':
      return true;
  }
}
