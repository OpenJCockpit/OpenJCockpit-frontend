import {
  agents,
  allProjects,
  groups,
  marketplaces,
  skills,
  specs,
  subagents,
  workflowAgents,
  workflows,
} from '../visual/fixtures.mjs';

// In-memory state behind the mock API. It lives as long as the dev server and starts from the
// fixtures the visual-regression runner uses, so edits survive reloads but not a server restart.
export type Rec = Record<string, unknown>;

const clone = <T>(value: T): T => structuredClone(value);
export const now = () => new Date().toISOString();

export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'item';

export class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new MockError(404, 'NOT_FOUND', `${what} not found`);

let counter = 0;
export const nextId = (prefix: string) => `${prefix}-${++counter}`;

export const db = {
  projects: clone(allProjects) as Rec[],
  workflows: clone(workflows) as Rec[],
  groups: clone(groups) as Rec[],
  agents: clone(agents) as Rec[],
  subagents: clone(subagents) as Rec[],
  skills: clone(skills) as Rec[],
  marketplaces: clone(marketplaces) as Rec[],
  a2aServices: [
    {
      id: 'litellm',
      name: 'LiteLLM',
      type: 'A2A',
      source: 'DASHBOARD',
      editable: true,
      baseUrl: 'http://litellm:4000',
      publicUrl: 'http://localhost:4100',
      hasApiKey: true,
      callerTokenUrl: null,
      callerClientId: null,
      hasCallerClientSecret: false,
      status: 'OK',
      message: null,
      agentCount: 3,
      updatedAt: '2026-01-05T10:00:00Z',
    },
  ] as Rec[],
  runs: [] as Rec[],
  opa: {
    enabled: false,
    baseUrl: 'http://localhost:8181',
    policyPath: '/v1/data/openjcockpit/allow',
    healthPath: '/health',
    timeoutSeconds: 5,
    failMode: 'CLOSED',
    decisionLoggingEnabled: true,
    decisionLogExportEnabled: false,
    environment: 'local',
    customerLabel: 'noordzee',
    projectLabel: 'noordzee',
    hasAuthToken: false,
  } as Rec,
};

/** State that exists once per project, created on first access. */
export function perProject<T>(store: Map<string, T>, projectId: string, init: () => T): T {
  let value = store.get(projectId);
  if (value === undefined) {
    value = init();
    store.set(projectId, value);
  }
  return value;
}

export const projectSpecs = new Map<string, Rec[]>();
export const specsOf = (projectId: string) =>
  perProject(projectSpecs, projectId, () => clone(specs) as Rec[]);

export interface QueueState {
  state: string;
  autoMergeAllowed: boolean;
  items: Rec[];
}
export const queues = new Map<string, QueueState>();
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** A spread of statuses so the queue dashboard shows every row variant. Positions are derived. */
function seedQueueItems(projectId: string): Rec[] {
  const base = (specFile: string, status: string, extra: Rec = {}): Rec => ({
    id: nextId('qi'),
    projectId,
    specFile,
    workflowId: 'wf1',
    workflowName: 'Spec to pull request',
    autoMerge: false,
    position: null,
    status,
    pullRequestUrls: [],
    createdBy: 'dev',
    createdAt: minutesAgo(120),
    ...extra,
  });
  return [
    base('specs/001-keyvault-secret-spi.md', 'MERGED', {
      autoMerge: true,
      workflowRunId: 'run-seed-1',
      runStatus: 'COMPLETED',
      pullRequestUrls: ['https://github.com/OpenJCockpit/OpenJCockpit/pull/101'],
      startedAt: minutesAgo(110),
      finishedAt: minutesAgo(80),
    }),
    base('specs/002-secret-ref-columns.md', 'FAILED', {
      failureReason: 'MERGE_CONFLICT',
      workflowRunId: 'run-seed-2',
      runStatus: 'COMPLETED',
      pullRequestUrls: ['https://github.com/OpenJCockpit/OpenJCockpit/pull/102'],
      startedAt: minutesAgo(75),
      finishedAt: minutesAgo(55),
    }),
    base('specs/003-openbao-adapter.md', 'RUNNING', {
      workflowRunId: 'run-seed-3',
      runStatus: 'RUNNING',
      startedAt: minutesAgo(12),
    }),
    base('specs/004-secret-broker-endpoint.md', 'AWAITING_MERGE', {
      workflowRunId: 'run-seed-4',
      runStatus: 'COMPLETED',
      pullRequestUrls: ['https://github.com/OpenJCockpit/OpenJCockpit/pull/104'],
      startedAt: minutesAgo(40),
      finishedAt: minutesAgo(25),
    }),
    base('specs/005-rotate-ui.md', 'QUEUED', { autoMerge: true, createdAt: minutesAgo(30) }),
    base('specs/006-secrets-health-endpoint.md', 'QUEUED', { createdAt: minutesAgo(20) }),
    base('specs/007-audit-events.md', 'QUEUED', { createdAt: minutesAgo(10) }),
  ];
}

export const queueOf = (projectId: string) =>
  perProject(queues, projectId, () => ({
    state: 'ACTIVE',
    autoMergeAllowed: false,
    items: seedQueueItems(projectId),
  }));

export const gitCredentials = new Map<string, Rec>();
export const integrationConfigs = {
  hermes: new Map<string, Rec>(),
  jira: new Map<string, Rec>(),
  'document-folder': new Map<string, Rec>(),
};

export function findBy(list: Rec[], key: string, value: string, what: string): Rec {
  const found = list.find((item) => item[key] === value);
  if (!found) throw notFound(what);
  return found;
}

/** Replaces the entry whose `key` equals `value`, or appends when there is none. */
export function upsert(list: Rec[], key: string, value: string, entry: Rec): Rec {
  const index = list.findIndex((item) => item[key] === value);
  if (index === -1) list.push(entry);
  else list[index] = entry;
  return entry;
}

export function remove(list: Rec[], key: string, value: string, what: string): void {
  const index = list.findIndex((item) => item[key] === value);
  if (index === -1) throw notFound(what);
  list.splice(index, 1);
}

/** Designer documents per workflow id. Seeded workflows get a graph; others answer 404 until saved. */
export const graphs = new Map<string, Rec>();
function seedGraph(id: string, name: string, agentRefs: string[]): Rec {
  const ids = ['input1', ...agentRefs.map((_, i) => `agent${i + 1}`), 'approval1', 'output1'];
  const nodes: Rec[] = [
    {
      id: 'input1',
      type: 'input',
      config: { fields: [{ name: 'spec', type: 'string', required: true }] },
    },
    ...agentRefs.map((ref, i) => ({
      id: `agent${i + 1}`,
      type: 'agent',
      label: ref,
      config: {
        agentRef: `local:${ref}`,
        prompt: 'Work on {{input1.spec}}',
        tools: [],
        maxSteps: 10,
      },
    })),
    {
      id: 'approval1',
      type: 'approval',
      config: { prompt: 'Approve the result?', maxIterations: 3 },
    },
    { id: 'output1', type: 'output', config: { value: `{{agent${agentRefs.length}.text}}` } },
  ];
  const edges: Rec[] = [];
  for (let i = 0; i < ids.length - 2; i++) {
    edges.push({ id: `e${i + 1}`, source: { node: ids[i] }, target: { node: ids[i + 1] } });
  }
  edges.push({
    id: `e${ids.length}`,
    source: { node: 'approval1', port: 'approved' },
    target: { node: 'output1' },
  });
  return {
    schemaVersion: 2,
    id,
    name,
    settings: { maxIterations: 50 },
    variables: [],
    nodes,
    edges,
    ui: { positions: Object.fromEntries(ids.map((n, i) => [n, { x: 200, y: i * 140 }])) },
  };
}
// The real server builds graphs from legacy agent lists without `ui.positions`. Every second seeded
// graph does the same, so the designer's lay-out-on-open path runs against the mock too.
let seeded = 0;
for (const wf of db.workflows) {
  const refs = (workflowAgents as Record<string, string[]>)[String(wf.id)] ?? [];
  if (refs.length === 0) continue;
  const graph = seedGraph(String(wf.id), String(wf.name), refs);
  if (seeded++ % 2 === 1) delete graph.ui;
  graphs.set(String(wf.id), graph);
}

/** The agent references of a workflow's graph, in the stored node order. */
export function graphAgentRefs(workflowId: string): string[] {
  const nodes = (graphs.get(workflowId)?.nodes as Rec[] | undefined) ?? [];
  return nodes.flatMap((n) => {
    const ref = (n.config as Rec | undefined)?.agentRef;
    return n.type === 'agent' && typeof ref === 'string' ? [ref] : [];
  });
}

// A workflow with no agents yet: the server flags its graph, so the workflows table shows the
// "needs attention" marker (and its tooltip) in the mock too.
const emptyId = 'wf-no-agents';
db.workflows.push({
  ...clone(workflows[0]!),
  id: emptyId,
  name: 'Empty workflow',
  graphStatus: 'NEEDS_ATTENTION',
});
graphs.set(emptyId, {
  ...seedGraph(emptyId, 'Empty workflow', []),
  nodes: [
    {
      id: 'input1',
      type: 'input',
      config: { fields: [{ name: 'spec', type: 'string', required: true }] },
    },
    { id: 'output1', type: 'output', config: { value: '' } },
  ],
  edges: [{ id: 'e1', source: { node: 'input1' }, target: { node: 'output1' } }],
  ui: { positions: { input1: { x: 200, y: 0 }, output1: { x: 200, y: 140 } } },
});
