import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { jevMeta } from './meta';

export const JevNode = memo(function JevNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={jevMeta} />;
});
