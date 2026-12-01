// @vitest-environment node
import { getNodeType } from './nodeTypes';

const agent = getNodeType('agent')!;
const base = agent.defaultConfig as Record<string, unknown>;
const codes = (c: Record<string, unknown>) =>
  agent.validate!(agent.configSchema.parse(c)).map((i) => i.code);

describe('agent node type', () => {
  it('default config parses and is clean', () => {
    expect(agent.configSchema.safeParse(base).success).toBe(true);
    expect(codes(base)).toEqual([]);
    expect(agent.ports(base).map((p) => p.id)).toEqual(['in', 'out']);
    expect(agent.ports(base).find((p) => p.id === 'out')?.dataType).toBe('string');
    expect(agent.outputPaths(base)).toEqual([{ path: 'text', type: 'string' }]);
  });

  it('lists templated fields', () => {
    expect(agent.templatedFields(base).map((f) => f.path)).toEqual(['prompt']);
    expect(agent.templatedFields({ ...base, systemPrompt: 's' }).map((f) => f.path)).toEqual([
      'systemPrompt',
      'prompt',
    ]);
  });

  it('maxSteps must be a positive integer', () => {
    expect(codes({ ...base, maxSteps: 0 })).toEqual(['agent-max-steps']);
    expect(codes({ ...base, maxSteps: 1.5 })).toEqual(['agent-max-steps']);
  });

  it('warns on unknown tools and errors on duplicates', () => {
    const issues = agent.validate!({ ...base, tools: ['nope', 'search_kb', 'search_kb'] });
    expect(issues.map((i) => [i.code, i.level])).toEqual([
      ['agent-unknown-tool', 'warning'],
      ['agent-tool-duplicate', undefined],
    ]);
  });
});
