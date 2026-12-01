// @vitest-environment node
import { registry, type EditorNodeType, type NodeCategory } from '../../registry';
import { groupByCategory, toEntries, V1_PALETTE_TYPES } from './paletteGroups';

const type = (t: string, category: NodeCategory, variants?: EditorNodeType['variants']) =>
  ({
    def: { type: t, label: t.toUpperCase() },
    category,
    icon: '•',
    summary: () => '',
    variants,
  }) as unknown as EditorNodeType;

describe('toEntries', () => {
  it('offers only the v1 node types when given the allowlist, but keeps them all in the registry', () => {
    const offered = toEntries(registry.list(), [], V1_PALETTE_TYPES).map((e) => e.type);
    expect(new Set(offered)).toEqual(V1_PALETTE_TYPES);
    expect(registry.list().map((t) => t.def.type)).toEqual(
      expect.arrayContaining(['llm', 'jev', 'http', 'retrieval', 'transform', 'map']),
    );
  });

  it('yields one entry for a type without variants', () => {
    expect(toEntries([type('a', 'io')])).toMatchObject([
      { key: 'a:default', type: 'a', label: 'A', icon: '•' },
    ]);
  });

  it('yields one entry per variant, in order, falling back to the type icon', () => {
    const entries = toEntries([
      type('j', 'jev', [
        { id: 'x', label: 'X', icon: '1', config: { k: 1 } },
        { id: 'y', label: 'Y' },
      ]),
    ]);
    expect(entries.map((e) => [e.key, e.label, e.icon, e.variant])).toEqual([
      ['j:x', 'X', '1', 'x'],
      ['j:y', 'Y', '•', 'y'],
    ]);
    expect(entries[0]!.config).toEqual({ k: 1 });
  });
});

describe('groupByCategory', () => {
  it('orders groups io, llm, jev, logic, tools and keeps order inside a group', () => {
    const groups = groupByCategory(
      toEntries([
        type('t1', 'tools'),
        type('j1', 'jev'),
        type('a1', 'llm'),
        type('i1', 'io'),
        type('a2', 'llm'),
        type('l1', 'logic'),
      ]),
    );
    expect(groups.map((g) => g.category)).toEqual(['io', 'llm', 'jev', 'logic', 'tools']);
    expect(groups[1]!.items.map((i) => i.type)).toEqual(['a1', 'a2']);
  });

  it('omits empty groups', () => {
    expect(groupByCategory(toEntries([type('a1', 'llm')])).map((g) => g.category)).toEqual(['llm']);
  });

  it('gives the expected sections and entries for the real registry', () => {
    const groups = groupByCategory(toEntries(registry.list()));
    expect(groups.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      ['Input / Output', ['Input', 'Output']],
      ['LLM', ['Agent', 'Prompt']],
      ['JEV', ['Choice', 'Score', 'Noul']],
      ['Logic', ['Condition', 'Approval', 'Map']],
      ['Data', ['Transform']],
      ['Tools', ['Tool', 'HTTP', 'Retrieval']],
    ]);
  });
});
