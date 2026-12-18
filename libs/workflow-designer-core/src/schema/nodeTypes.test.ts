// @vitest-environment node
import { checkComparison } from './nodeTypes/condition';
import { builtInNodeTypes, getNodeType } from './nodeTypes';

const get = (type: string) => {
  const def = getNodeType(type);
  if (!def) throw new Error(`no such type ${type}`);
  return def;
};
const ids = (type: string, config: unknown) =>
  get(type)
    .ports(config)
    .map((p) => p.id);

const jevConfig = (options: { id: string; label: string }[]) => ({
  model: 'm',
  state: 's',
  questions: [
    { id: 'urgency', type: 'choice', instructions: 'i {{a.b}}', criteria: { options } },
    { id: 'refund', type: 'noul', instructions: 'r' },
    {
      id: 'tier',
      type: 'score',
      instructions: 't',
      criteria: { scale: [{ id: 'a', label: 'A' }] },
    },
  ],
});

describe('built-in node types', () => {
  it.each(Object.keys(builtInNodeTypes))('%s: defaultConfig passes its own schema', (type) => {
    const def = get(type);
    expect(def.configSchema.safeParse(def.defaultConfig).success).toBe(true);
    expect(def.type).toBe(type);
  });

  it('getNodeType returns undefined for unknown types, including prototype keys', () => {
    expect(getNodeType('nope')).toBeUndefined();
    expect(getNodeType('constructor')).toBeUndefined();
  });

  it('input', () => {
    const config = {
      fields: [
        { name: 'ticket', type: 'string' },
        { name: 'n', type: 'number' },
      ],
    };
    expect(ids('input', config)).toEqual(['out']);
    expect(get('input').outputPaths(config)).toEqual([
      { path: 'ticket', type: 'string' },
      { path: 'n', type: 'number' },
    ]);
    expect(get('input').templatedFields(config)).toEqual([]);
  });

  it('llm', () => {
    const config = { provider: 'p', model: 'm', systemPrompt: 'sys', prompt: 'hi' };
    expect(ids('llm', config)).toEqual(['in', 'out']);
    expect(
      get('llm')
        .ports(config)
        .find((p) => p.id === 'out')?.dataType,
    ).toBe('string');
    expect(get('llm').outputPaths(config)).toEqual([{ path: 'text', type: 'string' }]);
    expect(get('llm').outputPaths({ ...config, outputSchema: { type: 'object' } })).toBe('any');
    // structured output means the value isn't known to be a plain string: the out port drops its type too.
    expect(
      get('llm')
        .ports({ ...config, outputSchema: { type: 'object' } })
        .find((p) => p.id === 'out')?.dataType,
    ).toBeUndefined();
    expect(
      get('llm')
        .templatedFields(config)
        .map((f) => f.path),
    ).toEqual(['systemPrompt', 'prompt']);
    expect(
      get('llm')
        .templatedFields({ ...config, systemPrompt: undefined })
        .map((f) => f.path),
    ).toEqual(['prompt']);
  });

  it('jev ports follow the choice options', () => {
    const two = jevConfig([
      { id: 'high', label: 'High' },
      { id: 'low', label: 'Low' },
    ]);
    expect(ids('jev', two)).toEqual(['in', 'out', 'urgency.high', 'urgency.low']);
    const three = jevConfig([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ]);
    expect(ids('jev', three)).toEqual(['in', 'out', 'urgency.a', 'urgency.b', 'urgency.c']);
    const branch = get('jev')
      .ports(two)
      .filter((p) => p.branch)
      .map((p) => p.id);
    expect(branch).toEqual(['urgency.high', 'urgency.low']);
  });

  it('jev output paths and templated fields', () => {
    const config = jevConfig([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(get('jev').outputPaths(config)).toEqual([
      { path: 'urgency.choice', type: 'string' },
      { path: 'urgency.confidence', type: 'number' },
      { path: 'urgency.probabilities' },
      { path: 'refund.noul', type: 'number' },
      { path: 'refund.confidence', type: 'number' },
      { path: 'refund.probabilities' },
      { path: 'tier.score', type: 'string' },
      { path: 'tier.confidence', type: 'number' },
      { path: 'tier.probabilities' },
    ]);
    expect(
      get('jev')
        .templatedFields(config)
        .map((f) => f.path),
    ).toEqual([
      'state',
      'questions[0].instructions',
      'questions[1].instructions',
      'questions[2].instructions',
    ]);
  });

  it('tool', () => {
    const config = { tool: 't', arguments: { q: '{{a.b}}', r: 'x' } };
    expect(ids('tool', config)).toEqual(['in', 'out']);
    expect(get('tool').outputPaths(config)).toEqual([{ path: 'result' }]); // type omitted: an arbitrary external shape
    expect(get('tool').templatedFields(config)).toEqual([
      { path: 'arguments.q', value: '{{a.b}}' },
      { path: 'arguments.r', value: 'x' },
    ]);
  });

  it('condition ports follow branch ids', () => {
    const config = {
      branches: [
        { id: 'yes', when: 'a > 1' },
        { id: 'no', else: true },
      ],
    };
    expect(ids('condition', config)).toEqual(['in', 'yes', 'no']);
    expect(get('condition').outputPaths(config)).toEqual([{ path: 'branch', type: 'string' }]);
    expect(get('condition').templatedFields(config)).toEqual([
      { path: 'branches[0].when', value: 'a > 1' },
    ]);
    expect(ids('condition', { branches: [{ id: 'only', else: true }] })).toEqual(['in', 'only']);
    // branch ports themselves stay untyped: they represent which path fired, not a payload
    expect(
      get('condition')
        .ports(config)
        .every((p) => p.dataType === undefined),
    ).toBe(true);
  });

  it('output', () => {
    expect(ids('output', { value: 'x' })).toEqual(['in']);
    expect(get('output').outputPaths({ value: 'x' })).toEqual([]);
    expect(get('output').templatedFields({ value: 'x' })).toEqual([{ path: 'value', value: 'x' }]);
    expect(get('output').templatedFields({ value: { a: '{{n.x}}', b: 1 } })).toEqual([
      { path: 'value.a', value: '{{n.x}}' },
    ]);
  });
});

describe('type-specific validate', () => {
  const codes = (type: string, config: unknown) =>
    get(type)
      .validate?.(config)
      .map((i) => i.code ?? 'node.rule');

  it('input: unique slug field names', () => {
    expect(
      codes('input', {
        fields: [
          { name: 'a', type: 'string' },
          { name: 'a', type: 'string' },
        ],
      }),
    ).toHaveLength(1);
    expect(codes('input', { fields: [{ name: 'Bad Name', type: 'string' }] })).toHaveLength(1);
    expect(codes('input', { fields: [{ name: 'ok', type: 'string' }] })).toEqual([]);
  });

  it('llm: temperature and maxTokens ranges', () => {
    const base = { provider: 'p', model: 'm', prompt: '' };
    expect(codes('llm', { ...base, temperature: 2 })).toEqual([]);
    expect(codes('llm', { ...base, temperature: 2.1 })).toEqual(['llm-temperature']);
    expect(codes('llm', { ...base, temperature: -0.1 })).toEqual(['llm-temperature']);
    expect(codes('llm', { ...base, maxTokens: 0 })).toEqual(['llm-max-tokens']);
    expect(codes('llm', { ...base, maxTokens: 1.5 })).toEqual(['llm-max-tokens']);
    expect(codes('llm', { ...base, maxTokens: 10 })).toEqual([]);
  });

  it('jev: rules', () => {
    const good = jevConfig([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(codes('jev', good)).toEqual([]);
    expect(codes('jev', { ...good, state: '' })).toEqual(['jev-state']);
    expect(codes('jev', jevConfig([{ id: 'a', label: 'A' }]))).toEqual(['jev-options']);
    expect(
      codes(
        'jev',
        jevConfig([
          { id: 'a', label: 'A' },
          { id: 'a', label: 'B' },
        ]),
      ),
    ).toEqual(['jev-option-duplicate']);
    expect(codes('jev', { ...good, questions: [good.questions[1], good.questions[1]] })).toEqual([
      'jev-question-duplicate',
    ]);
    expect(
      codes('jev', { ...good, questions: [{ id: 'Bad', type: 'noul', instructions: '' }] }),
    ).toEqual(['jev-question-id']);
  });

  it('jev: a choice question without options has no branch ports and needs options', () => {
    const noCriteria = {
      model: 'm',
      state: 's',
      questions: [{ id: 'q', type: 'choice', instructions: 'i' }],
    };
    const noOptions = {
      model: 'm',
      state: 's',
      questions: [{ id: 'q', type: 'choice', instructions: 'i', criteria: {} }],
    };
    for (const config of [noCriteria, noOptions]) {
      expect(ids('jev', config)).toEqual(['in', 'out']);
      expect(codes('jev', config)).toEqual(['jev-options']);
    }
  });

  describe('condition', () => {
    it('flags a non-else branch without a when', () => {
      expect(codes('condition', { branches: [{ id: 'a' }, { id: 'b', else: true }] })).toEqual([
        'condition-when',
      ]);
    });

    it.each(['>', '>=', '<', '<=', '==', '!=', 'contains'])('accepts operator %s', (op) => {
      expect(checkComparison(`{{a.b}} ${op} 5`)).toBeUndefined();
    });
    it('rejects a missing operand', () => {
      expect(checkComparison('{{a.b}} >')).toBeDefined();
      expect(checkComparison('> 5')).toBeDefined();
    });
    it('rejects two operators and none', () => {
      expect(checkComparison('1 < 2 < 3')).toBeDefined();
      expect(checkComparison('{{a.b}}')).toBeDefined();
    });
    it('ignores operator characters inside references', () => {
      expect(checkComparison('{{a.b}} == x')).toBeUndefined();
    });

    it('validates branches', () => {
      const ok = {
        branches: [
          { id: 'a', when: '1 > 0' },
          { id: 'b', else: true },
        ],
      };
      expect(codes('condition', ok)).toEqual([]);
      expect(codes('condition', { branches: [{ id: 'a', when: '1' }] })).toEqual([
        'condition-when',
      ]);
      expect(
        codes('condition', {
          branches: [
            { id: 'a', else: true },
            { id: 'a', else: true },
          ],
        }),
      ).toEqual(['condition-branch-duplicate', 'condition-else-count']);
      expect(
        codes('condition', {
          branches: [
            { id: 'a', else: true },
            { id: 'b', when: '1 > 0' },
          ],
        }),
      ).toEqual(['condition-else-last']);
      expect(codes('condition', { branches: [{ id: 'A', when: '1 > 0' }] })).toEqual([
        'condition-branch-id',
      ]);
    });
  });
});
