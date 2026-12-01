// @vitest-environment node
import { builtInNodeTypes, type WorkflowNode } from '../schema';
import { classifyNode } from './shapes';

function node(
  type: string,
  config: unknown = builtInNodeTypes[type]?.defaultConfig ?? {},
): WorkflowNode {
  return { id: 'n1', type, join: 'any', config: config as Record<string, unknown> };
}

describe('classifyNode', () => {
  it('classifies input as start (no in port)', () => {
    expect(classifyNode(node('input'))).toBe('start');
  });

  it('classifies output as end (no out port)', () => {
    expect(classifyNode(node('output'))).toBe('end');
  });

  it('classifies condition as decision (branch ports)', () => {
    expect(classifyNode(node('condition'))).toBe('decision');
  });

  it('classifies approval as decision (branch ports)', () => {
    expect(classifyNode(node('approval'))).toBe('decision');
  });

  it('classifies a jev with a choice question as decision', () => {
    const config = {
      model: 'jev-latest',
      state: '',
      questions: [
        {
          id: 'urgency',
          type: 'choice',
          instructions: '',
          criteria: {
            options: [
              { id: 'high', label: 'High' },
              { id: 'low', label: 'Low' },
            ],
          },
        },
      ],
    };
    expect(classifyNode(node('jev', config))).toBe('decision');
  });

  it('classifies a jev with no choice questions as default (no branch ports)', () => {
    expect(classifyNode(node('jev'))).toBe('default');
  });

  it.each(['llm', 'agent', 'tool', 'http', 'retrieval', 'transform', 'map'])(
    'classifies %s as default',
    (type) => {
      expect(classifyNode(node(type))).toBe('default');
    },
  );

  it('classifies an unknown type as default without throwing', () => {
    expect(classifyNode(node('totally-unknown-type', {}))).toBe('default');
  });

  it('classifies default without throwing when ports() throws on malformed config', () => {
    // `condition`'s ports() reads `config.branches.map(...)`; an empty object has no `branches`.
    expect(() => classifyNode(node('condition', {}))).not.toThrow();
    expect(classifyNode(node('condition', {}))).toBe('default');
  });
});
