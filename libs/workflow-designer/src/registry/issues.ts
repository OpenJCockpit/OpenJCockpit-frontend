import { createContext, useContext } from 'react';

import type { AnnotationPatch } from '@openjcockpit/workflow-designer-core';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';

const EMPTY: ReadonlyMap<string, ValidationIssue[]> = new Map();

/** node id → issues. The editor provides this later; without a provider every node has none. */
export const IssuesContext = createContext<ReadonlyMap<string, ValidationIssue[]>>(EMPTY);

const NONE: ValidationIssue[] = [];

export function useNodeIssues(nodeId: string): ValidationIssue[] {
  return useContext(IssuesContext).get(nodeId) ?? NONE;
}

export interface NodeActions {
  focusNode(id: string): void;
  showInProblems(id: string): void;
  /** Edits a note or group in place. */
  updateAnnotation(id: string, patch: AnnotationPatch): void;
}

/** What a node's controls may do to the editor. Without a provider they are display only. */
export const NodeActionsContext = createContext<NodeActions | undefined>(undefined);
