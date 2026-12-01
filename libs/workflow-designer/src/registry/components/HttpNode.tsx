import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { httpMeta } from './meta';

export const HttpNode = memo(function HttpNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={httpMeta} />;
});
