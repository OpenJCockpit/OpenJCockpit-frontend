import { useStoreWithEqualityFn } from 'zustand/traditional';

import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triageFixture = fixtureDefinition();
import { fromDefinition, WorkflowSchema } from '@openjcockpit/workflow-designer-core';
import { createWorkflowStore } from './createWorkflowStore';
import type { WorkflowStore } from './types';

export const workflowStore = createWorkflowStore(fromDefinition(WorkflowSchema.parse(triageFixture)));

export function useWorkflowStore<T>(selector: (s: WorkflowStore) => T, equality?: (a: T, b: T) => boolean): T {
  return useStoreWithEqualityFn(workflowStore, selector, equality);
}
