// @vitest-environment node
import { builtInNodeTypes } from '@openjcockpit/workflow-designer-core';
import { createRegistry } from './createRegistry';
import { registry } from './index';
import {
  conditionMeta,
  inputMeta,
  jevMeta,
  llmMeta,
  outputMeta,
  toolMeta,
} from './components/meta';
import type { EditorNodeType } from './types';

const Dummy = () => null;
const entry = (type: string): EditorNodeType => ({
  def: { ...builtInNodeTypes.input!, type },
  component: Dummy,
  icon: 'x',
  category: 'io',
  summary: () => '',
});

describe('createRegistry', () => {
  it('registers in order and looks up by type', () => {
    const r = createRegistry([entry('a'), entry('b')], Dummy);
    expect(r.list().map((e) => e.def.type)).toEqual(['a', 'b']);
    expect(r.get('b')?.def.type).toBe('b');
    expect(r.get('nope')).toBeUndefined();
  });

  it('throws on duplicate type', () => {
    expect(() => createRegistry([entry('a'), entry('a')], Dummy)).toThrow();
  });

  it('keeps nodeTypes identity stable', () => {
    const r = createRegistry([entry('a')], Dummy);
    const before = r.nodeTypes;
    r.get('a');
    r.list();
    expect(r.nodeTypes).toBe(before);
    expect(r.nodeTypes.default).toBe(Dummy);
  });
});

describe('built-in registry', () => {
  it('has an entry for every schema type', () => {
    expect(
      registry
        .list()
        .map((e) => e.def.type)
        .sort(),
    ).toEqual(Object.keys(builtInNodeTypes).sort());
  });

  it('keys nodeTypes by def.type', () => {
    for (const e of registry.list()) expect(registry.nodeTypes[e.def.type]).toBe(e.component);
  });
});

describe('summary', () => {
  it.each([
    [
      llmMeta,
      { provider: 'anthropic', model: 'claude-sonnet-5', prompt: '' },
      'anthropic · claude-sonnet-5',
    ],
    [jevMeta, { questions: [{}, {}] }, '2 questions'],
    [jevMeta, { questions: [{}] }, '1 question'],
    [toolMeta, { tool: 'search_kb', arguments: {} }, 'search_kb'],
    [conditionMeta, { branches: [{}, {}, {}] }, '3 branches'],
    [inputMeta, { fields: [{ name: 'a' }, { name: 'b' }] }, 'a, b'],
    [outputMeta, { value: 'x' }, ''],
  ])('%#', (meta, config, expected) => {
    expect(meta.summary(config)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    5,
    'x',
    [],
    {},
    { fields: 3, questions: 'x', branches: null, tool: 1, provider: 2 },
  ])('never throws on malformed config %#', (config) => {
    for (const e of registry.list()) expect(() => e.summary(config)).not.toThrow();
  });

  it('returns empty string for wrong shapes', () => {
    for (const e of registry.list()) expect(e.summary({ nonsense: true })).toBe('');
  });

  it('has twelve types, with llm and jev in their own categories', () => {
    expect(registry.list()).toHaveLength(12);
    expect(registry.get('llm')?.category).toBe('llm');
    expect(registry.get('jev')?.category).toBe('jev');
    expect(registry.get('agent')?.category).toBe('llm');
  });
});

describe('createRegistry annotations', () => {
  const annotation = (kind: 'note' | 'group') => ({
    kind,
    label: kind,
    icon: 'x',
    component: Dummy,
    form: Dummy,
    palette: true,
  });

  it('rejects an annotation kind that repeats a node type or another annotation', () => {
    expect(() => createRegistry([entry('note')], Dummy, [annotation('note')])).toThrow(/Duplicate/);
    expect(() => createRegistry([], Dummy, [annotation('note'), annotation('note')])).toThrow(
      /Duplicate/,
    );
  });
});
