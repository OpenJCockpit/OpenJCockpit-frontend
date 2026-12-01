import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { transformMeta } from './meta';

export const TransformNode = memo(function TransformNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={transformMeta} />;
});
