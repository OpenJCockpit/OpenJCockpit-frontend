# Workflow definition schema (draft v1)

The definition is the product of this app: a neutral JSON document that a separate system consumes. It is independent of React Flow's internal node/edge shape. A mapping layer converts between them (see the end of this document).

Status: **draft**. The open design questions are settled (see "Decisions" at the end). JEV details come from a summarized blog post and must be checked against the official API docs.

## Principles

- **Neutral and versioned.** Integer `schemaVersion`, one migration function per bump.
- **No execution semantics beyond what's written here.** The consuming system decides how to run it.
- **No secrets.** Credentials are referenced by name (`secretRef`), never embedded.
- **Layout is separate from meaning.** Positions and viewport live under `ui` and can be dropped without changing behavior.
- **Extensible.** Node `type` is an open string resolved through the node registry. Unknown types must round-trip unchanged (preserve `config` as-is, and flag them in validation).
- **Ports are derived, not stored.** A node's ports come from its type plus its config. The document only stores the port ids that edges attach to.

## Top-level document

```jsonc
{
  "schemaVersion": 2,
  "id": "wf_01HZ...", // stable id, generated on create
  "name": "Support ticket triage",
  "description": "",
  "settings": {
    "maxIterations": 50, // guard for cycles, see "Loops"
  },
  "variables": [
    // workflow-level values, read as {{$vars.<name>}}
    { "name": "team", "type": "string", "default": "support" },
  ],
  "nodes": [/* Node[] */],
  "edges": [/* Edge[] */],
  "ui": {
    "viewport": { "x": 0, "y": 0, "zoom": 1 },
    "positions": { "input1": { "x": 0, "y": 0 } }, // keyed by node id
  },
}
```

| Field                    | Type                       | Notes                                                                            |
| ------------------------ | -------------------------- | -------------------------------------------------------------------------------- |
| `schemaVersion`          | integer                    | Required. Currently 2. v1 files load and migrate (adds `annotations`).           |
| `id`                     | string                     | Required, stable.                                                                |
| `name`                   | string                     | Required, non-empty.                                                             |
| `description`            | string                     | Optional.                                                                        |
| `settings.maxIterations` | integer                    | Optional. Upper bound on how many times any node may run, to stop runaway loops. |
| `variables[]`            | `{ name, type, default? }` | `type` is `string \| number \| boolean \| json`. Names are unique.               |
| `nodes[]`                | Node                       | See below.                                                                       |
| `edges[]`                | Edge                       | See below.                                                                       |
| `ui`                     | object                     | Optional. Ignored by the consumer.                                               |

## Node

```jsonc
{
  "id": "jev1", // unique, used in {{references}}
  "type": "jev", // resolved via the node registry
  "label": "Classify ticket",
  "config": {/* validated by the type's schema */},
}
```

- **`id`** is a slug matching `^[a-z][a-z0-9_]*$`, unique in the workflow. It is human-readable because it appears in references (`{{llm1.text}}`). Renaming a node must rewrite every reference to it (a refactor step in the editor).
- **`type`** is a string. Built-in types: `input`, `llm`, `agent`, `jev`, `tool`, `http`, `retrieval`, `transform`, `condition`, `approval`, `map`, `output`.
- **`config`** shape depends on `type` (see "Node types").

## Edge

```jsonc
{
  "id": "e1",
  "source": { "node": "jev1", "port": "urgency.high" },
  "target": { "node": "llm1", "port": "in" },
  "label": "high", // optional, display only
}
```

- `port` defaults to `"in"` for targets and `"out"` for sources when omitted.
- Duplicate edges (same source and target ports) and self-connections are invalid.
- Cycles are **valid**.

### Ports

- Every node has one default input port `in` and one default output port `out`, except where the type says otherwise (`input` has no `in`, `output` has no `out`).
- Some types declare **dynamic output ports** derived from config. Port ids for those are namespaced with a dot, for example `<questionId>.<optionId>` on `jev`, or `<branchId>` on `condition`.
- If a config change removes a port that an edge uses, the editor flags that edge as invalid (or removes it, with an undo entry). The stored document must never contain edges to non-existent ports after a successful save.

## Control flow

### Branching

An edge leaves from a named output port. A branching node (`condition`, `jev` with a `choice` question) exposes one output port per branch, and **exactly one** branch port is taken per run of the node. Non-branching ports (`out`) always fire.

### Fan-out

Multiple edges leaving the same non-branch port all fire. The consumer may run the targets in parallel. The definition makes no ordering promise between them.

### Fan-in (join)

When a node has several incoming edges, `join` controls when it runs. It is a property of the node, outside `config`, so every node type gets it.

```jsonc
{ "id": "merge1", "type": "output", "join": "all", "config": {} }
```

| `join`            | Meaning                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `"any"` (default) | Run each time any incoming edge delivers.                                                                   |
| `"all"`           | Wait until all _active_ incoming edges have delivered. Edges from branches that were not taken don't count. |

Inside a loop, `all` counts only deliveries from the current iteration. A delivery from an earlier iteration doesn't satisfy it.

### Loops

There is no dedicated loop node. A loop is a cycle in the graph. To leave the cycle, route through a branching node whose one branch leads out of the loop. `settings.maxIterations` bounds runaway cycles. When the bound is hit, the consumer must stop the run and report that the limit was reached. The definition doesn't say whether that counts as failure or a partial result. An optional `settings.onLimit` (`"fail"` or `"stop"`) may be added in a later version.

Iterating over a list (map/for-each) is a separate node type, out of scope for v1.

## References

Text fields marked "templated" in a node's config schema may contain `{{ ... }}` expressions.

### Grammar (v1)

```
reference := "{{" ws path ws "}}"
path      := root ( "." segment )*
root      := "$vars" | nodeId
segment   := identifier | index         // index = [0-9]+
```

- `{{$vars.team}}`: a workflow variable. The `$` prefix keeps the variable namespace apart from node ids, because a node id (a slug) can never contain `$`. No node id is reserved, so a node may be called `vars` or `input`.
- `{{input1.ticket}}`, `{{llm1.text}}`, `{{jev1.urgency.choice}}`: a field of a node's output, addressed by node id then output path. This includes `input` nodes, which are referenced by their own id like any other node. There is no shorthand for "the" input node.
- No functions, operators or filters in v1. Anything more complex belongs in a future `transform` node.
- Escaping: `\{{` renders a literal `{{`.

### Output shape per node type

Each node type declares the shape of its output (see "Node types"). The registry exposes this shape so the editor can autocomplete paths and the validator can check them.

### Which nodes may be referenced ("upstream" rule)

Node **N** may reference node **M** if **M can reach N** by following edges (M is an ancestor of N).

- In an acyclic part of the graph this is the usual "upstream" meaning.
- If N and M are in the same cycle, each can reach the other. The reference is valid but resolves, when M has not yet run in the current pass, to the value from M's **previous iteration**, or `null` on the first pass. The validator warns when a reference goes "backwards" along a cycle so the author knows. "Backwards" is decided by walking the graph depth-first from the input nodes and treating the edge that closes each loop as the back edge: a reference to a node that runs earlier in the same pass is fine, and one that is only reached by going round the loop warns.
- References to nodes that cannot reach N are errors.
- References to `$vars.*` are always valid if the variable exists.

The previous-iteration behavior is implicit in v1. Explicit syntax such as `{{prev.llm1.text}}` can be added later if the warnings prove confusing.

## Node types

Each type defines: config fields, output shape, and ports.

### `input`

Entry point.

```jsonc
"config": {
  "fields": [ { "name": "ticket", "type": "string", "required": true } ]
}
```

- Ports: no `in`; `out`.
- Output: `{ <field name>: <value> }`.

### `llm`

```jsonc
"config": {
  "provider": "anthropic",
  "model": "claude-sonnet-5",
  "systemPrompt": "You are a support assistant.",   // templated
  "prompt": "Summarize: {{input1.ticket}}",           // templated
  "temperature": 0.2,
  "maxTokens": 1024,
  "outputSchema": null                                // optional JSON Schema for structured output
}
```

- Ports: `in`, `out`.
- Output: `{ text: string }`, or the parsed object when `outputSchema` is set.
- `provider` and `model` come from the provider registry (data, not code).

### `agent`

```jsonc
"config": {
  "agentRef": "local:researcher",                      // agent from the host catalog: local:<name> or a2a:<provider>:<name>
  "prompt": "Answer: {{input1.question}}",             // templated, the task
  "tools": ["search_kb"],                              // skill ids from the host skill catalog
  "maxSteps": 10                                       // positive integer
}
```

- Ports: `in`, `out`.
- Output: `{ text: string }`, same as `llm`.
- Provider, model and system prompt belong to the referenced agent, not to the node.
- Validation: `node.agent-ref-missing` (error), `node.agent-max-steps` (error), `node.agent-tool-duplicate` (error). Whether a ref or skill still exists is catalog data, so the schema does not check it.

### `jev`

Calls a JEV decision model. **Verify against official docs before finalizing.**

```jsonc
"config": {
  "model": "jev-latest",
  "state": "{{input1.ticket}}",                         // templated; text, JSON or array of text
  "questions": [
    {
      "id": "urgency",
      "type": "choice",
      "instructions": "How urgent is this ticket?",   // templated
      "criteria": {
        "options": [
          { "id": "high", "label": "High", "description": "Customer is blocked" },
          { "id": "low",  "label": "Low" }
        ]
      }
    },
    {
      "id": "refund",
      "type": "noul",
      "instructions": "Is the customer asking for a refund?"
    }
  ]
}
```

- Question `id`: slug, unique within the node.
- Question `type`: `choice` | `noul` | `score`.
- `criteria`: for `choice`, `options[]`. For `score`, an ordered `scale[]` of `{ id, label }` (provisional: confirm against the official docs). `noul` needs none.
- Ports: `in`; `out` (always fires with all results); plus, for **`choice`** questions, one output port per option, id `<questionId>.<optionId>` (for example `urgency.high`), which fires when that option is the selected one.
- Several `choice` questions: each contributes its own set of option ports, and the node fires **one port per `choice` question**, so it can fan out to several branches at once. This is intended: a node isn't restricted to one routing question.
- Output:
  ```jsonc
  {
    "<questionId>": {
      "choice": "high", // choice
      "noul": 0.82, // noul
      "score": "medium", // score
      "confidence": 0.9,
      "probabilities": { "high": 0.9, "low": 0.1 },
    },
  }
  ```
  Only the field matching the question's `type` is present. References look like `{{jev1.urgency.choice}}` and `{{jev1.refund.noul}}`.

### `tool`

```jsonc
"config": {
  "tool": "search_kb",                      // tool or skill id from the host catalog
  "arguments": { "query": "{{input1.ticket}}" }   // each value templated
}
```

- Ports: `in`, `out`.
- Output: `{ result: <json> }`.

### `http`

```jsonc
"config": {
  "method": "GET",                              // GET | POST | PUT | PATCH | DELETE
  "url": "{{$vars.api_base}}/tickets/{{input1.ticket_id}}",  // templated
  "headers": { "Accept": "application/json" },  // each value templated
  "body": "",                                    // templated, optional; meaningful for non-GET/DELETE
  "auth": { "type": "none" },                    // | { type: 'bearer', tokenRef } | { type: 'basic', usernameRef, passwordRef }
  "timeoutMs": 10000                             // optional, positive integer
}
```

- Ports: `in`, `out`.
- Output: `{ status: number, headers: <json>, body: <unknown> }`.
- `auth.tokenRef` / `usernameRef` / `passwordRef` are secret names, not templated strings — resolved by the consumer's secret store, never embedded in the document.
- Validation: `node.http-url-empty` (error), `node.http-body-ignored` (warning; GET/DELETE with a non-empty body), `node.http-auth-ref-empty` (error), `node.http-timeout` (error), `node.http-header-literal-secret` (warning; a header named like `Authorization`/`X-Api-Key` with a non-templated literal value).

### `transform`

Reshapes upstream data into new fields. Two modes:

```jsonc
"config": {
  "mode": "fields",
  "fields": [
    { "name": "urgency", "value": "{{jev1.urgency.choice}}" },
    { "name": "ticket", "value": "{{input1.ticket}}", "parseJson": true }
  ]
}
```

```jsonc
"config": {
  "mode": "code",
  "code": "return { urgency: input.jev1.urgency.choice };",  // raw, NOT templated
  "outputSchema": null                                       // optional JSON Schema, documentation only
}
```

- Ports: `in`, `out` (both modes).
- `fields` mode output: one field per entry, parsed as JSON when `parseJson: true`. `code` mode output: `'any'` always, regardless of `outputSchema` — a hand-written return statement isn't trusted to match it at authoring time.
- `code` is never templated: `{{ }}` inside it is literal text handed to the consumer, same spirit as `tool`'s arbitrary result shape.
- Validation: `node.transform-field-id` (error), `node.transform-field-duplicate` (error), `node.transform-code-empty` (error), `node.transform-code-template-literal` (warning).

### `retrieval`

```jsonc
"config": {
  "source": "knowledge_base",                    // id from the retrieval-source registry
  "query": "{{input1.ticket}}",                  // templated
  "topK": 5,
  "filters": { "team": "{{$vars.team}}" },       // each value templated, optional
  "minScore": 0.5                                 // optional, 0–1
}
```

- Ports: `in`, `out`.
- Output: `{ results: <json array of chunks> }` (per-chunk shape is a source's own business, not addressable field-by-field).
- Validation: `node.retrieval-top-k` (error), `node.retrieval-min-score` (error), `node.retrieval-unknown-source` (warning; sources are data and can change).

### `condition`

Branches on expressions, top to bottom, first match wins.

```jsonc
"config": {
  "branches": [
    { "id": "refund", "when": "{{jev1.refund.noul}} > 0.7" },
    { "id": "other",  "else": true }
  ]
}
```

- `when` is a templated comparison. Expression language for v1: a single comparison between two operands, using `>`, `>=`, `<`, `<=`, `==`, `!=` or `contains`. No functions and no `and`/`or`. For anything more, chain condition nodes.
- Ports: `in`; one output port per branch, id `<branchId>`. Exactly one fires.
- Validation: at most one `else`, and it must be last.
- Output: `{ branch: string }`.

### `approval`

A human-in-the-loop gate: routes on one of two outcomes, like `condition` with exactly two fixed branches.

```jsonc
"config": {
  "prompt": "Approve refund of {{jev1.refund_amount}} for {{input1.ticket_id}}?",  // templated
  "assignedTo": "{{$vars.team}}",              // templated, optional
  "timeoutMs": 3600000,                         // optional, positive integer
  "timeoutBehavior": "reject",                  // 'reject' | 'proceed', only meaningful with timeoutMs
  "maxIterations": 3                            // optional, positive integer; enables the `changes` port
}
```

- Ports: `in`; `approved` and `rejected`, both branch ports — exactly one fires per run. A timeout counts as `rejected` unless `timeoutBehavior: 'proceed'`. When `maxIterations` is set, a third branch port `changes` (approve with comments) exists too; wire it back to the reviewed node to re-run it with the reviewer's comment, at most `maxIterations` times.
- Output: `{ decision: 'approved' | 'rejected', respondedBy: string, comment: string }`.
- Validation: `node.approval-prompt-empty` (error), `node.approval-timeout-ms` (error), `node.approval-timeout-behavior-unused` (warning), `node.approval-max-iterations` (error).

### `map`

Iterates a list without a dedicated loop construct — the body is ordinary nodes wired into a cycle back to `map`. There is no dedicated loop node; a loop is a cycle in the graph (see "Loops" above).

```jsonc
"config": {
  "items": "{{input1.ticket_ids}}",   // templated; must resolve to a JSON array
  "concurrency": "sequential"          // 'sequential' | 'parallel', default 'sequential'
}
```

- Ports:
  - `in` (target) — starts iterating `items` from index 0.
  - `next` (target) — the loop-back entry point; the last node of the body wires here to advance to the next index.
  - `item` (source) — fires once per element. Downstream nodes read `{{map1.item}}` and `{{map1.index}}`.
  - `done` (source) — fires once, after the last iteration has reported completion via `next`.
- `map` is the first built-in type with two `in` ports.
- Output: `{ item: <unknown>, index: number }`.
- Validation: `node.map-items-empty` (error), `map-unclosed` (warning, structural — no edge targets this node's `next` port).

### `output`

Exit point.

```jsonc
"config": {
  "value": "{{llm1.text}}"    // templated; string or a JSON object of templated values
}
```

- Ports: `in`; no `out`.
- A workflow may have several `output` nodes (for example one per branch).

## Validation rules

Errors block export. Warnings don't.

| Level   | Rule                                                                                                                                          |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| error   | `schemaVersion` known; ids unique; `name` non-empty                                                                                           |
| error   | Node `id` matches slug pattern; `type` is registered _(unknown types: warning, preserved)_                                                    |
| error   | Node `config` passes its type's schema                                                                                                        |
| error   | Edge endpoints reference existing nodes and existing ports                                                                                    |
| error   | No self-connection, no duplicate edge                                                                                                         |
| error   | At least one `input` node and one `output` node                                                                                               |
| error   | Every reference resolves: node/variable exists, path exists in the output shape, and the target node can reach the referencing node           |
| error   | `condition`: at most one `else`, last                                                                                                         |
| error   | `jev`: unique question ids; `choice` has at least 2 options with unique ids                                                                   |
| error   | `http`: `url` non-empty; `auth` ref fields non-empty for `bearer`/`basic`; `timeoutMs` a positive integer when set                            |
| error   | `transform`: `fields[].name` a unique slug (`fields` mode); `code` non-empty (`code` mode)                                                    |
| error   | `retrieval`: `topK` a positive integer; `minScore` in `[0, 1]` when set                                                                       |
| error   | `approval`: `prompt` non-empty; `timeoutMs` a positive integer when set                                                                       |
| error   | `map`: `items` non-empty                                                                                                                      |
| warning | Node unreachable from any `input` node                                                                                                        |
| warning | Node with no outgoing edge that isn't an `output` node                                                                                        |
| warning | Reference goes backwards along a cycle (resolves to previous iteration)                                                                       |
| warning | Cycle exists and `settings.maxIterations` is unset                                                                                            |
| warning | Unknown node type (kept as-is)                                                                                                                |
| warning | `http`: `body` set on a `GET`/`DELETE` request; a secret-shaped header (`Authorization`, `X-Api-Key`, …) holds a literal, non-templated value |
| warning | `transform`: `code` contains `{{` (never interpolated)                                                                                        |
| warning | `retrieval`: `source` isn't a known retrieval source                                                                                          |
| warning | `approval`: `timeoutBehavior` set without `timeoutMs`                                                                                         |
| warning | `map`: no edge targets this node's `next` port — the loop can't advance                                                                       |

## Versioning and migrations

- `schemaVersion` is an integer.
- `migrations[n]` upgrades a document from version n to n+1. Loading applies them in order.
- Additive, optional fields don't require a bump. Renames, removals and semantic changes do.
- Documents with a newer version than the app understands are refused with a clear message, not silently downgraded.

## Zod sketch

```ts
import { z } from 'zod';

const slug = z.string().regex(/^[a-z][a-z0-9_]*$/);

const PortRef = z.object({ node: slug, port: z.string().optional() });

export const Edge = z.object({
  id: z.string(),
  source: PortRef,
  target: PortRef,
  label: z.string().optional(),
});

export const Node = z.object({
  id: slug,
  type: z.string(), // validated against the registry, not an enum
  label: z.string().optional(),
  join: z.enum(['any', 'all']).default('any'),
  config: z.record(z.unknown()), // narrowed by the registry's per-type schema
});

export const Workflow = z.object({
  schemaVersion: z.literal(1),
  id: z.string(),
  name: z.string().min(1),
  description: z.string().optional(),
  settings: z.object({ maxIterations: z.number().int().positive().optional() }).default({}),
  variables: z
    .array(
      z.object({
        name: slug,
        type: z.enum(['string', 'number', 'boolean', 'json']),
        default: z.unknown().optional(),
      }),
    )
    .default([]),
  nodes: z.array(Node),
  edges: z.array(Edge),
  ui: z
    .object({
      viewport: z.object({ x: z.number(), y: z.number(), zoom: z.number() }).optional(),
      positions: z.record(z.object({ x: z.number(), y: z.number() })).optional(),
    })
    .optional(),
});
```

Each registry entry supplies its own `configSchema`. `Workflow` validation runs the structural schema first, then each node's `configSchema`, then the cross-node rules (ports, references, reachability).

## Mapping to React Flow

| Definition                               | React Flow                                          |
| ---------------------------------------- | --------------------------------------------------- |
| `node.id`                                | `node.id`                                           |
| `node.type`                              | `node.type` (registry key → custom component)       |
| `ui.positions[node.id]`                  | `node.position` (default to auto-layout if missing) |
| `node.label`, `node.config`, `node.join` | `node.data.{label, config, join}`                   |
| `edge.source.node` / `.port`             | `edge.source` / `edge.sourceHandle`                 |
| `edge.target.node` / `.port`             | `edge.target` / `edge.targetHandle`                 |
| `edge.label`                             | `edge.label`                                        |
| `ui.viewport`                            | `defaultViewport` / `setViewport`                   |

- Handle ids equal port ids, so `sourceHandle` and `targetHandle` map one-to-one.
- The editor keeps React Flow state in its Zustand store and converts with `toDefinition(state)` and `fromDefinition(doc)`. These two functions are the only place the two shapes meet, and both need round-trip tests (`fromDefinition(toDefinition(x))` preserves nodes, edges, config and positions).

## Example

```json
{
  "schemaVersion": 2,
  "id": "wf_example",
  "name": "Support ticket triage",
  "settings": { "maxIterations": 50 },
  "variables": [],
  "nodes": [
    {
      "id": "input1",
      "type": "input",
      "config": { "fields": [{ "name": "ticket", "type": "string", "required": true }] }
    },
    {
      "id": "jev1",
      "type": "jev",
      "label": "Classify",
      "config": {
        "model": "jev-latest",
        "state": "{{input1.ticket}}",
        "questions": [
          {
            "id": "urgency",
            "type": "choice",
            "instructions": "How urgent is this ticket?",
            "criteria": {
              "options": [
                { "id": "high", "label": "High" },
                { "id": "low", "label": "Low" }
              ]
            }
          }
        ]
      }
    },
    {
      "id": "llm1",
      "type": "llm",
      "label": "Draft escalation",
      "config": {
        "provider": "anthropic",
        "model": "claude-sonnet-5",
        "prompt": "Write an escalation note for: {{input1.ticket}}",
        "temperature": 0.2,
        "maxTokens": 512
      }
    },
    { "id": "out_high", "type": "output", "config": { "value": "{{llm1.text}}" } },
    { "id": "out_low", "type": "output", "config": { "value": "Queued for normal handling" } }
  ],
  "edges": [
    { "id": "e1", "source": { "node": "input1" }, "target": { "node": "jev1" } },
    {
      "id": "e2",
      "source": { "node": "jev1", "port": "urgency.high" },
      "target": { "node": "llm1" },
      "label": "high"
    },
    { "id": "e3", "source": { "node": "llm1" }, "target": { "node": "out_high" } },
    {
      "id": "e4",
      "source": { "node": "jev1", "port": "urgency.low" },
      "target": { "node": "out_low" },
      "label": "low"
    }
  ]
}
```

## Decisions

- **`join: "all"`:** waits only for active incoming edges. Inside a loop, only current-iteration deliveries count.
- **Loop back-references:** implicit previous-iteration behavior plus a validator warning. Explicit `prev.` syntax is deferred.
- **`maxIterations` reached:** the consumer stops and reports the limit. An optional `settings.onLimit` is deferred.
- **`condition` expressions:** one comparison between two operands, no `and`/`or` in v1.
- **JEV routing:** a node may route on several `choice` questions.
- **No reserved node ids.** Variables use the `$vars` root instead, and there is no `{{input.x}}` shorthand.
- **Secrets** are referenced by name (`secretRef`), never stored.

## Still to do

- JEV: verify the API, and the `score` criteria shape, against the official docs.
- Map/for-each over lists (future node type).

## Annotations (schema v2)

Notes and groups document a workflow on the canvas. They live in a top-level `annotations` array, never in `nodes`, so the validator, reference resolution and any consumer of `nodes` never see them. Ids share one namespace with node ids.

```jsonc
"annotations": [
  { "id": "note1", "kind": "note", "text": "Retries live in the caller.", "color": "yellow" },
  { "id": "group1", "kind": "group", "title": "Triage", "color": "blue", "members": ["jev1", "note1"] }
],
"ui": { "positions": { "note1": { "x": 0, "y": 0 } }, "sizes": { "note1": { "w": 200, "h": 120 } } }
```

- `color`: `yellow`, `blue`, `green`, `pink` or `grey`.
- `members` are node or note ids. A node is in at most one group and groups do not nest. Unknown members are dropped on load (`annotation.member-missing` warning).
- All positions in `ui.positions` are absolute. `ui.sizes` holds annotation sizes only.
- Validation: `annotation.id-duplicate` (error), `annotation.member-missing` (warning).

## Exporters

This document is also the source of truth for three one-way exporters (`src/exporters/`, spec: [exporters-spec.md](../specs/exporters-spec.md)): a Mermaid `flowchart` and a Graphviz DOT diagram of an open workflow, and a JSON Schema (draft 2020-12) for this format itself, checked into the repo at [`workflow.schema.json`](workflow.schema.json). None of the three round-trip — this app doesn't consume Mermaid, DOT, or anything validated only against the published schema, same spirit as "No execution semantics beyond what's written here" above: this is a view of the document, not another way to author one.
