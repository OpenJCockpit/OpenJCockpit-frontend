import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { retrievalMeta } from './meta';

export const RetrievalNode = memo(function RetrievalNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={retrievalMeta} />;
});
