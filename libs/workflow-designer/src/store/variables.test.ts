// @vitest-environment node
import { coerceDefault, nextVariableName } from './variables';

describe('coerceDefault', () => {
  it('has nothing to carry over for an undefined default', () => {
    expect(coerceDefault(undefined, 'string')).toBeUndefined();
  });

  it('keeps a default that already fits', () => {
    expect(coerceDefault('a', 'string')).toBe('a');
    expect(coerceDefault(3, 'number')).toBe(3);
  });

  it.each([
    [5, 'string', '5'],
    [true, 'string', 'true'],
    [{}, 'string', undefined],
    ['5', 'number', 5],
    [' 2.5 ', 'number', 2.5],
    ['  ', 'number', undefined],
    ['abc', 'number', undefined],
    [true, 'number', undefined],
    ['true', 'boolean', true],
    ['false', 'boolean', false],
    ['yes', 'boolean', undefined],
    [{ a: 1 }, 'json', { a: 1 }],
    ['x', 'json', 'x'],
    [5, 'boolean', undefined],
  ] as const)('%j -> %s gives %j', (value, type, expected) => {
    expect(coerceDefault(value, type)).toEqual(expected);
  });
});

describe('nextVariableName', () => {
  it('picks the first unused varN', () => {
    expect(nextVariableName([])).toBe('var1');
    expect(nextVariableName(['var1', 'var3', 'other'])).toBe('var2');
  });
});
