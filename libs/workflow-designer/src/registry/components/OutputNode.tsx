import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { outputMeta } from './meta';

export const OutputNode = memo(function OutputNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={outputMeta} />;
});
