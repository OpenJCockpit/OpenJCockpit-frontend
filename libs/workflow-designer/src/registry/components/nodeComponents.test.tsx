import { render, screen } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import type { ComponentType } from 'react';

import { AgentNode } from './AgentNode';
import { ApprovalNode } from './ApprovalNode';
import { HttpNode } from './HttpNode';
import { MapNode } from './MapNode';
import { RetrievalNode } from './RetrievalNode';
import { ToolNode } from './ToolNode';
import { TransformNode } from './TransformNode';

const cases: [string, ComponentType<never>, string, unknown, string][] = [
  ['agent', AgentNode, 'Agent', { agentRef: 'local:x', tools: [] }, 'local:x · 0 tools'],
  ['approval', ApprovalNode, 'Approval', { prompt: 'Ship it?' }, 'Ship it?'],
  ['http', HttpNode, 'HTTP', { method: 'GET', url: '/x' }, 'GET /x'],
  ['map', MapNode, 'Map', { items: '{{a.b}}' }, '{{a.b}}'],
  ['retrieval', RetrievalNode, 'Retrieval', { source: 'docs' }, 'docs'],
  ['tool', ToolNode, 'Tool', { tool: 'search' }, 'search'],
  ['transform', TransformNode, 'Transform', { mode: 'code' }, 'code'],
];

describe('node components', () => {
  it.each(cases)(
    '%s renders its summary through BaseNode',
    (type, Component, label, config, summary) => {
      const Node = Component as unknown as ComponentType<Record<string, unknown>>;
      render(
        <ReactFlowProvider
          initialNodes={[{ id: 'n1', position: { x: 0, y: 0 }, data: {} }]}
          initialEdges={[]}
        >
          <Node id="n1" type={type} data={{ join: 'any', config }} />
        </ReactFlowProvider>,
      );
      expect(screen.getByText(summary)).toBeInTheDocument();
      expect(screen.getByText(new RegExp(label, 'i'))).toBeInTheDocument();
    },
  );
});
