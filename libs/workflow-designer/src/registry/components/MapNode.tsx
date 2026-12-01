import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';

import type { WorkflowFlowNode } from '@openjcockpit/workflow-designer-core';
import { BaseNode } from './BaseNode';
import { mapMeta } from './meta';

export const MapNode = memo(function MapNode(props: NodeProps<WorkflowFlowNode>) {
  return <BaseNode {...props} meta={mapMeta} />;
});
