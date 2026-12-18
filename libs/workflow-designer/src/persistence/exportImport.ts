import type { StoreApi } from 'zustand/vanilla';

import { fromDefinition, toDot, toMermaid } from '@openjcockpit/workflow-designer-core';
import type { Workflow } from '@openjcockpit/workflow-designer-core';
import type { WorkflowStore } from '../store';
import {
  diagramFilename,
  exportFilename,
  parseWorkflowJson,
  serializeWorkflow,
  type ParseJsonError,
} from './serialize';

export type ExportOutcome =
  | { ok: true; filename: string; text: string; errorCount: number }
  | { ok: false; reason: 'has-errors'; errorCount: number; warningCount: number }
  | { ok: false; reason: 'unrepresentable'; message: string };

export function prepareExport(
  store: StoreApi<WorkflowStore>,
  options?: { force?: boolean },
): ExportOutcome {
  const state = store.getState();
  let def: Workflow;
  try {
    def = state.getDefinition();
  } catch (err) {
    return {
      ok: false,
      reason: 'unrepresentable',
      message: err instanceof Error ? err.message : String(err),
    };
  }
  const errorCount = state.issues.filter((i) => i.level === 'error').length;
  const warningCount = state.issues.length - errorCount;
  if (errorCount > 0 && !options?.force) {
    return { ok: false, reason: 'has-errors', errorCount, warningCount };
  }
  return { ok: true, filename: exportFilename(def.name), text: serializeWorkflow(def), errorCount };
}

export type DiagramFormat = 'mermaid' | 'dot';

export type DiagramExportOutcome =
  | { ok: true; filename: string; text: string }
  | { ok: false; reason: 'unrepresentable'; message: string };

/**
 * Mermaid and Graphviz DOT export of the open workflow. Unlike `prepareExport`, never gated on
 * validation errors — there is no downstream execution consumer to protect, and a diagram of a
 * broken workflow is often exactly what a reader wants while fixing it. The only failure is the same
 * `unrepresentable` case JSON export has (an empty name mid-edit means there's no `Workflow` to read).
 */
export function prepareDiagramExport(
  store: StoreApi<WorkflowStore>,
  format: DiagramFormat,
): DiagramExportOutcome {
  let def: Workflow;
  try {
    def = store.getState().getDefinition();
  } catch (err) {
    return {
      ok: false,
      reason: 'unrepresentable',
      message: err instanceof Error ? err.message : String(err),
    };
  }
  const text = format === 'mermaid' ? toMermaid(def) : toDot(def);
  return { ok: true, filename: diagramFilename(def.name, format), text };
}

export type ImportOutcome =
  { ok: true; noLayout: boolean } | { ok: false; source: 'parse'; error: ParseJsonError };

/**
 * Loads a workflow JSON file into the open editor, replacing the current document (and its undo
 * history). Whether to ask before discarding unsaved edits, and where the result is stored, is the
 * host's call: this layer only parses and loads. A bad file changes nothing.
 */
export function importWorkflowText(store: StoreApi<WorkflowStore>, text: string): ImportOutcome {
  const parsed = parseWorkflowJson(text);
  if (!parsed.ok) return { ok: false, source: 'parse', error: parsed.error };

  const def = parsed.workflow;
  store.getState().loadWorkflow(fromDefinition(def));

  const positions = def.ui?.positions ?? {};
  const noLayout = def.nodes.length > 0 && !def.nodes.some((n) => n.id in positions);
  return { ok: true, noLayout };
}
