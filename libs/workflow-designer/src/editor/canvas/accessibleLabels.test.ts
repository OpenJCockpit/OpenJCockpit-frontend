import type { Edge } from '@xyflow/react';

import type { AppNode } from '@openjcockpit/workflow-designer-core';
import { loadFixture, node } from '../inspector/inspectorTestUtils';
import { workflowStore } from '../editorTestUtils';
import { ariaLabelForEdge, ariaLabelForNode } from './accessibleLabels';

const raw = (id: string, type: string | undefined, data: object = {}): AppNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data: { config: {}, join: 'any', ...data },
});

const edge = (source: string, target: string, extra: Partial<Edge> = {}): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  ...extra,
});

describe('ariaLabelForNode fallbacks', () => {
  it('uses the raw type for an unregistered node, without a summary', () => {
    expect(ariaLabelForNode(raw('x1', 'mystery'))).toBe('mystery: x1');
  });

  it('calls a node without any type "Node"', () => {
    expect(ariaLabelForNode(raw('x1', undefined, { label: 'Thing' }))).toBe('Node: Thing');
  });

  it('describes a registered node by its label when it has one', () => {
    loadFixture();
    expect(ariaLabelForNode(node('llm1'))).toMatch(/^LLM: Draft escalation/);
  });
});

describe('ariaLabelForEdge', () => {
  beforeEach(() => loadFixture());
  const nodes = () => workflowStore.getState().nodes;

  it('falls back to the ids for endpoints that do not exist', () => {
    expect(ariaLabelForEdge(edge('ghost', 'phantom'), nodes())).toBe('Edge from ghost to phantom');
  });

  it('names no port for unregistered node types', () => {
    const odd = [raw('a', 'mystery'), raw('b', undefined)];
    expect(ariaLabelForEdge(edge('a', 'b'), odd)).toBe('Edge from a to b');
  });

  it('names no port for annotations', () => {
    const note = {
      id: 'n1',
      type: 'note',
      position: { x: 0, y: 0 },
      data: { annotation: { id: 'n1', kind: 'note', text: '', color: 'yellow' } },
    } as AppNode;
    expect(ariaLabelForEdge(edge('n1', 'llm1'), [note, node('llm1')])).toBe(
      'Edge from n1 to Draft escalation (in)',
    );
  });

  it('names no port when a node config does not parse', () => {
    const broken = [raw('a', 'condition', { config: { nonsense: 1 } }), node('llm1')];
    expect(ariaLabelForEdge(edge('a', 'llm1'), broken)).toBe(
      'Edge from a to Draft escalation (in)',
    );
  });

  it('names no port when the handle does not exist on the node', () => {
    expect(ariaLabelForEdge(edge('input1', 'llm1', { sourceHandle: 'nope' }), nodes())).toBe(
      'Edge from input1 to Draft escalation (in)',
    );
  });

  it('adds the edge label only when it is a non-empty string', () => {
    const base = edge('input1', 'llm1');
    expect(ariaLabelForEdge({ ...base, label: 'x' }, nodes())).toMatch(/, labeled "x"$/);
    expect(ariaLabelForEdge({ ...base, label: '' }, nodes())).not.toMatch(/labeled/);
    expect(ariaLabelForEdge({ ...base, label: 3 }, nodes())).not.toMatch(/labeled/);
  });
});
