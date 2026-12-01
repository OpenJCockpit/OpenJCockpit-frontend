// @vitest-environment node
import type { Edge } from '@xyflow/react';

import type { AppNode } from '@openjcockpit/workflow-designer-core';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { focusTargetOf, issueTarget, sortIssues } from './problems';

const node = (id: string, label?: string) =>
  ({
    id,
    type: 'llm',
    position: { x: 0, y: 0 },
    data: { config: {}, join: 'any', ...(label ? { label } : {}) },
  }) as AppNode;
const nodes = [node('a', 'Alpha'), node('b')];
const edges: Edge[] = [{ id: 'e1', source: 'a', target: 'b' }];
const issue = (o: Partial<ValidationIssue>): ValidationIssue => ({
  level: 'error',
  code: 'x',
  message: 'm',
  ...o,
});

describe('sortIssues', () => {
  it('puts errors first, keeps order within a level, and does not mutate', () => {
    const input = [
      issue({ level: 'warning', code: 'w1' }),
      issue({ code: 'e1' }),
      issue({ level: 'warning', code: 'w2' }),
      issue({ code: 'e2' }),
    ];
    const copy = [...input];
    expect(sortIssues(input).map((i) => i.code)).toEqual(['e1', 'e2', 'w1', 'w2']);
    expect(input).toEqual(copy);
  });
});

describe('issueTarget', () => {
  it('uses the node label, else its id', () => {
    expect(issueTarget(issue({ nodeId: 'a' }), nodes, edges, 'Workflow')).toEqual({
      kind: 'node',
      label: 'Alpha',
    });
    expect(issueTarget(issue({ nodeId: 'b' }), nodes, edges, 'Workflow')).toEqual({
      kind: 'node',
      label: 'b',
    });
  });
  it('shows source → target for an edge', () => {
    expect(issueTarget(issue({ edgeId: 'e1', nodeId: 'a' }), nodes, edges, 'Workflow')).toEqual({
      kind: 'edge',
      label: 'Alpha → b',
    });
  });
  it('falls back to the workflow when the node or edge is gone', () => {
    expect(issueTarget(issue({ nodeId: 'gone' }), nodes, edges, 'Workflow').kind).toBe('workflow');
    expect(issueTarget(issue({ edgeId: 'gone' }), nodes, edges, 'Workflow').kind).toBe('workflow');
    expect(issueTarget(issue({}), nodes, edges, 'Workflow').kind).toBe('workflow');
  });
});

describe('focusTargetOf', () => {
  it('prefers the edge and focuses both endpoints', () => {
    expect(focusTargetOf(issue({ edgeId: 'e1', nodeId: 'a' }), edges)).toEqual({
      edgeId: 'e1',
      nodeIds: ['a', 'b'],
    });
  });
  it('handles node-only and workflow-level issues', () => {
    expect(focusTargetOf(issue({ nodeId: 'a' }), edges)).toEqual({ nodeIds: ['a'] });
    expect(focusTargetOf(issue({}), edges)).toBeUndefined();
  });
  it('falls through when the edge no longer exists', () => {
    expect(focusTargetOf(issue({ edgeId: 'gone', nodeId: 'a' }), edges)).toEqual({
      nodeIds: ['a'],
    });
    expect(focusTargetOf(issue({ edgeId: 'gone' }), edges)).toBeUndefined();
  });
});
