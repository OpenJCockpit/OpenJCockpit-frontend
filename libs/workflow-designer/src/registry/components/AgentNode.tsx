import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { agentMeta } from './meta';

export const AgentNode = memo(function AgentNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={agentMeta} />;
});
