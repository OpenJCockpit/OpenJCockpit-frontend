// @vitest-environment node
import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triageFixture = fixtureDefinition();
import {
  fromDefinition,
  WorkflowSchema,
  type ValidationIssue,
} from '@openjcockpit/workflow-designer-core';
import type { AppNode } from '@openjcockpit/workflow-designer-core';
import { analyzeDocument, deriveIssues, groupIssuesByNode } from './issues';

const demo = () => fromDefinition(WorkflowSchema.parse(structuredClone(triageFixture)));

describe('deriveIssues', () => {
  it('returns just the issues of the analysis', () => {
    const state = demo();
    expect(deriveIssues(state)).toEqual(analyzeDocument(state).issues);
  });
});

describe('analyzeDocument', () => {
  it('stringifies a thrown value that is not an Error', () => {
    const state = demo();
    Object.defineProperty(state, 'nodes', {
      get() {
        throw 'boom';
      },
    });
    expect(analyzeDocument(state)).toEqual({
      definition: undefined,
      issues: [{ level: 'error', code: 'document.unrepresentable', message: 'boom' }],
    });
  });

  it('returns the definition for a valid state, with no errors for the fixture', () => {
    const { definition, issues } = analyzeDocument(demo());
    expect(definition?.id).toBe('wf_example');
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('reports an invalid config against its node', () => {
    const state = demo();
    state.nodes = state.nodes.map((n) =>
      n.id === 'llm1' ? ({ ...n, data: { ...n.data, config: {} } } as AppNode) : n,
    );
    expect(analyzeDocument(state).issues.some((i) => i.nodeId === 'llm1')).toBe(true);
  });

  it('reports a non-slug node id as exactly one unrepresentable issue without throwing', () => {
    const state = demo();
    state.nodes = [{ ...state.nodes[0]!, id: 'Bad Id' }];
    state.edges = [];
    const { definition, issues } = analyzeDocument(state);
    expect(definition).toBeUndefined();
    expect(issues.map((i) => i.code)).toEqual(['document.unrepresentable']);
  });
});

describe('groupIssuesByNode', () => {
  const issues: ValidationIssue[] = [
    { level: 'error', code: 'a', message: '', nodeId: 'n1' },
    { level: 'warning', code: 'b', message: '', nodeId: 'n1' },
    { level: 'error', code: 'c', message: '' },
  ];

  it('groups by node id and drops issues without one', () => {
    const map = groupIssuesByNode(issues);
    expect([...map.keys()]).toEqual(['n1']);
    expect(map.get('n1')).toHaveLength(2);
  });

  it('returns the same map for the same array', () => {
    expect(groupIssuesByNode(issues)).toBe(groupIssuesByNode(issues));
  });
});
