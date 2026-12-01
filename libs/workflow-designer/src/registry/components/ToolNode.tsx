import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { toolMeta } from './meta';

export const ToolNode = memo(function ToolNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={toolMeta} />;
});
