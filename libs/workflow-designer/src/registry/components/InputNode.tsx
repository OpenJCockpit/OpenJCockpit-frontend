import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { inputMeta } from './meta';

export const InputNode = memo(function InputNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={inputMeta} />;
});
