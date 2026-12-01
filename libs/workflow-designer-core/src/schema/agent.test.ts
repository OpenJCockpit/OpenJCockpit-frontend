// @vitest-environment node
import { getNodeType } from './nodeTypes';

const agent = getNodeType('agent')!;
const base: Record<string, unknown> = {
  ...(agent.defaultConfig as Record<string, unknown>),
  agentRef: 'local:writer',
};
const codes = (c: Record<string, unknown>) =>
  agent.validate!(agent.configSchema.parse(c)).map((i) => i.code);

describe('agent node type', () => {
  it('default config parses; it only lacks an agent', () => {
    const fresh = agent.defaultConfig as Record<string, unknown>;
    expect(agent.configSchema.safeParse(fresh).success).toBe(true);
    expect(codes(fresh)).toEqual(['agent-ref-missing']);
    expect(codes(base)).toEqual([]);
    expect(codes({ ...base, agentRef: '  ' })).toEqual(['agent-ref-missing']);
    expect(agent.ports(base).map((p) => p.id)).toEqual(['in', 'out']);
    expect(agent.ports(base).find((p) => p.id === 'out')?.dataType).toBe('string');
    expect(agent.outputPaths(base)).toEqual([{ path: 'text', type: 'string' }]);
  });

  it('lists templated fields', () => {
    expect(agent.templatedFields(base).map((f) => f.path)).toEqual(['prompt']);
  });

  it('maxSteps must be a positive integer', () => {
    expect(codes({ ...base, maxSteps: 0 })).toEqual(['agent-max-steps']);
    expect(codes({ ...base, maxSteps: 1.5 })).toEqual(['agent-max-steps']);
  });

  it('errors on duplicate tools', () => {
    const issues = agent.validate!(agent.configSchema.parse({ ...base, tools: ['a', 'b', 'a'] }));
    expect(issues.map((i) => i.code)).toEqual(['agent-tool-duplicate']);
  });
});
