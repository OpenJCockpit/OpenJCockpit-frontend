import {
  parseWorkflow,
  type ParseError,
  type Workflow,
} from '@openjcockpit/workflow-designer-core';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type ParseJsonError =
  ParseError | { kind: 'json' | 'too-large'; message: string; detail?: string };
export type ParseJsonResult =
  { ok: true; workflow: Workflow } | { ok: false; error: ParseJsonError };

export function serializeWorkflow(def: Workflow): string {
  return JSON.stringify(def, null, 2) + '\n';
}

export function parseWorkflowJson(text: string): ParseJsonResult {
  // Length in UTF-16 units is a cheap lower bound on bytes; good enough for a size guard.
  if (text.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: { kind: 'too-large', message: 'File is larger than 5 MiB.' } };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      error: {
        kind: 'json',
        message: `Not valid JSON: ${(err as Error).message}`,
        detail: (err as Error).message,
      },
    };
  }
  return parseWorkflow(json);
}

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return base || 'workflow';
}

export function exportFilename(name: string): string {
  return `${slugifyName(name)}.workflow.json`;
}

/** Same slug as `exportFilename`, with the diagram exporters' own suffix. */
export function diagramFilename(name: string, format: 'mermaid' | 'dot'): string {
  return `${slugifyName(name)}${format === 'mermaid' ? '.mermaid.mmd' : '.dot'}`;
}
