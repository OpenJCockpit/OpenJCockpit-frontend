import { LATEST_SCHEMA_VERSION, WorkflowSchema, type Workflow } from './workflow';

export type ParseError =
  | { kind: 'not-object'; message: string }
  | { kind: 'newer-version'; message: string; version: number }
  | { kind: 'invalid'; message: string; issues: { path: string; message: string }[] };

export type ParseResult = { ok: true; workflow: Workflow } | { ok: false; error: ParseError };

/** `migrations[n]` upgrades a document from version n to n + 1. */
const migrations: Record<number, (doc: Record<string, unknown>) => Record<string, unknown>> = {
  // v2 adds `annotations` (notes and groups) and `ui.sizes`.
  1: (doc) => ({ ...doc, annotations: [] }),
};

export function parseWorkflow(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: { kind: 'not-object', message: 'Workflow must be a JSON object.' } };
  }

  let doc = input as Record<string, unknown>;
  const version = doc.schemaVersion;
  if (typeof version === 'number' && Number.isInteger(version)) {
    if (version > LATEST_SCHEMA_VERSION) {
      return {
        ok: false,
        error: {
          kind: 'newer-version',
          version,
          message: `Workflow schema version ${version} is newer than the latest supported version (${LATEST_SCHEMA_VERSION}).`,
        },
      };
    }
    for (let v = version; v < LATEST_SCHEMA_VERSION; v++) {
      const migrate = migrations[v];
      if (!migrate) break; // the schema check below reports the unsupported version
      doc = { ...migrate(doc), schemaVersion: v + 1 };
    }
  }

  const result = WorkflowSchema.safeParse(doc);
  if (result.success) return { ok: true, workflow: result.data };
  return {
    ok: false,
    error: {
      kind: 'invalid',
      message: 'Workflow does not match the schema.',
      issues: result.error.issues.map((i) => ({ path: formatPath(i.path), message: i.message })),
    },
  };
}

export function formatPath(path: PropertyKey[]): string {
  let out = '';
  for (const seg of path) {
    if (typeof seg === 'number') out += `[${seg}]`;
    else out += out ? `.${String(seg)}` : String(seg);
  }
  return out;
}
