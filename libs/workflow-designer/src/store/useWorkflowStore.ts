import { createContext, createElement, useContext, type ReactNode } from 'react';
import type { StoreApi } from 'zustand';
import { useStoreWithEqualityFn } from 'zustand/traditional';

import type { WorkflowStore } from './types';

export type WorkflowStoreApi = StoreApi<WorkflowStore>;

const WorkflowStoreContext = createContext<WorkflowStoreApi | null>(null);

/** Gives one editor instance its own document store, so several designers can coexist. */
export function WorkflowStoreProvider({
  store,
  children,
}: {
  store: WorkflowStoreApi;
  children: ReactNode;
}) {
  return createElement(WorkflowStoreContext.Provider, { value: store }, children);
}

/** The imperative store (getState/subscribe) of the enclosing editor. */
export function useWorkflowStoreApi(): WorkflowStoreApi {
  const store = useContext(WorkflowStoreContext);
  if (!store) throw new Error('useWorkflowStoreApi must be used inside a WorkflowStoreProvider');
  return store;
}

export function useWorkflowStore<T>(
  selector: (s: WorkflowStore) => T,
  equality?: (a: T, b: T) => boolean,
): T {
  return useStoreWithEqualityFn(useWorkflowStoreApi(), selector, equality);
}
