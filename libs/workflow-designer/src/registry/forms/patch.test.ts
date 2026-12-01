// @vitest-environment node
import { mergeConfigPatch, nextName, parseNumberInput, setKey } from './patch';

describe('mergeConfigPatch', () => {
  it('sets keys, keeps unmentioned and unknown keys, and removes keys patched to undefined', () => {
    const raw = { a: 1, b: 2, unknown: 'kept' };
    expect(mergeConfigPatch(raw, { a: 5, c: 3, b: undefined })).toEqual({
      a: 5,
      c: 3,
      unknown: 'kept',
    });
  });

  it('never mutates its input', () => {
    const raw = structuredClone({ a: 1, b: 2 });
    mergeConfigPatch(raw, { a: 9, b: undefined });
    expect(raw).toEqual({ a: 1, b: 2 });
  });
});

describe('parseNumberInput', () => {
  it.each([
    ['1', 1],
    ['0.5', 0.5],
    ['-2', -2],
    ['1e3', 1000],
  ])('accepts %s', (text, value) => expect(parseNumberInput(text)).toEqual({ ok: true, value }));

  it('treats the empty string as no value', () =>
    expect(parseNumberInput('')).toEqual({ ok: true, value: undefined }));

  it.each(['abc', '1.2.3', ' ', 'Infinity'])('rejects %j', (text) =>
    expect(parseNumberInput(text)).toEqual({ ok: false }),
  );
});

describe('setKey / nextName', () => {
  it('sets or removes a key on a copy', () => {
    const obj = { a: 1 };
    expect(setKey(obj, 'b', 2)).toEqual({ a: 1, b: 2 });
    expect(setKey(obj, 'a', undefined)).toEqual({});
    expect(obj).toEqual({ a: 1 });
  });

  it('picks the smallest unused number', () => {
    expect(nextName('field', [])).toBe('field1');
    expect(nextName('field', ['field1', 'field3'])).toBe('field2');
  });
});
