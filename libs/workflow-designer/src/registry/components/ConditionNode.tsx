import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { conditionMeta } from './meta';

export const ConditionNode = memo(function ConditionNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={conditionMeta} />;
});
