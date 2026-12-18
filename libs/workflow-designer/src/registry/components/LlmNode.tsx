import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { llmMeta } from './meta';

export const LlmNode = memo(function LlmNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={llmMeta} />;
});
