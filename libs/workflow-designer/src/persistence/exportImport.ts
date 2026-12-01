import type { StoreApi } from 'zustand/vanilla';

import { toDot, toMermaid } from '@openjcockpit/workflow-designer-core';
import type { Workflow } from '@openjcockpit/workflow-designer-core';
import type { WorkflowStore } from '../store';
import type { SaveError } from './autosave';
import { flushBeforeLeaving, openWorkflow, type ActionContext, type ActionOptions } from './workflowActions';
import { diagramFilename, exportFilename, parseWorkflowJson, serializeWorkflow, type ParseJsonError } from './serialize';
import { newWorkflowId } from '../store';

export type ExportOutcome =
  | { ok: true; filename: string; text: string; errorCount: number }
  | { ok: false; reason: 'has-errors'; errorCount: number; warningCount: number }
  | { ok: false; reason: 'unrepresentable'; message: string };

export function prepareExport(store: StoreApi<WorkflowStore>, options?: { force?: boolean }): ExportOutcome {
  const state = store.getState();
  let def: Workflow;
  try {
    def = state.getDefinition();
  } catch (err) {
    return { ok: false, reason: 'unrepresentable', message: err instanceof Error ? err.message : String(err) };
  }
  const errorCount = state.issues.filter((i) => i.level === 'error').length;
  const warningCount = state.issues.length - errorCount;
  if (errorCount > 0 && !options?.force) return { ok: false, reason: 'has-errors', errorCount, warningCount };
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
export function prepareDiagramExport(store: StoreApi<WorkflowStore>, format: DiagramFormat): DiagramExportOutcome {
  let def: Workflow;
  try {
    def = store.getState().getDefinition();
  } catch (err) {
    return { ok: false, reason: 'unrepresentable', message: err instanceof Error ? err.message : String(err) };
  }
  const text = format === 'mermaid' ? toMermaid(def) : toDot(def);
  return { ok: true, filename: diagramFilename(def.name, format), text };
}

export type ImportOutcome =
  | { ok: true; renamedId: boolean; noLayout: boolean }
  | { ok: false; source: 'parse'; error: ParseJsonError }
  | { ok: false; source: 'storage'; error: SaveError };

export function importWorkflowText(ctx: ActionContext, text: string, opts?: ActionOptions): ImportOutcome {
  const parsed = parseWorkflowJson(text);
  if (!parsed.ok) return { ok: false, source: 'parse', error: parsed.error };

  const left = flushBeforeLeaving(ctx, opts);
  if (!left.ok) return { ok: false, source: 'storage', error: left.error };

  let def = parsed.workflow;
  const list = ctx.backend.list();
  const taken = new Set(list.ok ? list.value.map((i) => i.id) : []);
  taken.add(ctx.store.getState().id);
  const renamedId = taken.has(def.id);
  if (renamedId) def = { ...def, id: newWorkflowId() };

  const saved = ctx.backend.save(def);
  if (!saved.ok) return { ok: false, source: 'storage', error: saved.error };
  const opened = openWorkflow(ctx, def.id, { discardUnsaved: true });
  if (!opened.ok) return { ok: false, source: 'storage', error: opened.error };

  const positions = def.ui?.positions ?? {};
  const noLayout = def.nodes.length > 0 && !def.nodes.some((n) => n.id in positions);
  return { ok: true, renamedId, noLayout };
}
