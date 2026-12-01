import { act } from '@testing-library/react';

import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triage = fixtureDefinition();
import { fromDefinition, WorkflowSchema } from '@openjcockpit/workflow-designer-core';
import { workflowStore } from '../editorTestUtils';

/** Loads the triage fixture into the default store and optionally selects a node. */
export function loadFixture(selectId?: string) {
  act(() => {
    workflowStore
      .getState()
      .loadWorkflow(fromDefinition(WorkflowSchema.parse(structuredClone(triage))));
    if (selectId) workflowStore.getState().selectNodes([selectId]);
  });
}

export const node = (id: string) => workflowStore.getState().nodes.find((n) => n.id === id)!;
