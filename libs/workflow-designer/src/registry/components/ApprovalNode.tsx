import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { approvalMeta } from './meta';

export const ApprovalNode = memo(function ApprovalNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={approvalMeta} />;
});
