import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
import { fromDefinition } from '@openjcockpit/workflow-designer-core';

import { createWorkflowStore } from './createWorkflowStore';
import { WorkflowStoreProvider, type WorkflowStoreApi } from './useWorkflowStore';

/** A fresh store seeded with the sample triage workflow. */
export const demoStore = (): WorkflowStoreApi =>
  createWorkflowStore(fromDefinition(fixtureDefinition()));

/** Render inside a WorkflowStoreProvider; returns the store for driving and asserting. */
export function renderWithStore(
  ui: ReactElement,
  { store = demoStore(), ...options }: RenderOptions & { store?: WorkflowStoreApi } = {},
) {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <WorkflowStoreProvider store={store}>{children}</WorkflowStoreProvider>
  );
  return { store, ...render(ui, { wrapper: Wrapper, ...options }) };
}
