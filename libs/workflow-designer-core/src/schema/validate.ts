import {
  buildAdjacency,
  canReach,
  forwardAdjacency,
  isInCycle,
  reachableFrom,
  successors,
} from './graph';
import { resolvePort } from './ids';
import { formatPath } from './migrate';
import { parseComparison } from './nodeTypes/condition';
import {
  getNodeType,
  type DataType,
  type NodeTypeDef,
  type OutputField,
  type Port,
} from './nodeTypes';
import { parseReferences, VARS_ROOT } from './references';
import { defaultMatchesType } from './variables';
import type { Workflow, WorkflowNode } from './workflow';

const NUMERIC_OPERATORS = new Set(['>', '>=', '<', '<=']);

export type IssueLevel = 'error' | 'warning';

export interface ValidationIssue {
  level: IssueLevel;
  code: string; // stable, e.g. 'edge.port-missing'
  message: string;
  /** Values interpolated into `message`, so a UI can re-render it in another language from `code`. */
  params?: Record<string, string | number | undefined>;
  nodeId?: string;
  edgeId?: string;
  path?: string; // inside config, e.g. 'questions[0].criteria.options'
}

interface NodeInfo {
  node: WorkflowNode;
  def?: NodeTypeDef;
  /** Config as parsed by the type's schema; undefined when the type is unknown or the config is invalid. */
  config?: unknown;
  configIssues: { path: string; message: string }[];
  ports?: Port[];
}

function analyze(node: WorkflowNode): NodeInfo {
  const def = getNodeType(node.type);
  if (!def) return { node, configIssues: [] };
  const parsed = def.configSchema.safeParse(node.config);
  if (!parsed.success) {
    return {
      node,
      def,
      configIssues: parsed.error.issues.map((i) => ({
        path: formatPath(i.path),
        message: i.message,
      })),
    };
  }
  return { node, def, config: parsed.data, configIssues: [], ports: def.ports(parsed.data) };
}

/** A path is valid if it matches, prefixes, or extends (into free-form JSON) a declared output path. */
function isKnownPath(declared: OutputField[], segments: string[]): boolean {
  if (segments.length === 0) return true;
  const path = segments.join('.');
  return declared.some(
    (f) => f.path === path || f.path.startsWith(`${path}.`) || path.startsWith(`${f.path}.`),
  );
}

/**
 * The declared type of `operand` when it is *exactly* one whole `{{reference}}` (not text with a
 * reference embedded) and that reference resolves to a node output or variable with a known type.
 * Anything else (embedded, malformed, unresolved, or a path with no declared type) returns undefined,
 * which the caller treats as "don't warn" — see `ref.type-mismatch`'s Non-goals.
 */
function wholeReferenceType(
  operand: string,
  infoById: Map<string, NodeInfo>,
  variableTypes: Map<string, DataType>,
): DataType | undefined {
  const { refs, errors } = parseReferences(operand);
  if (errors.length > 0 || refs.length !== 1 || refs[0]!.raw !== operand) return undefined;
  const ref = refs[0]!;
  if (ref.root === VARS_ROOT) {
    return ref.segments.length === 1 ? variableTypes.get(ref.segments[0]!) : undefined;
  }
  const target = infoById.get(ref.root);
  if (!target?.def || target.config === undefined) return undefined;
  const declared = target.def.outputPaths(target.config);
  if (declared === 'any') return undefined;
  return declared.find((f) => f.path === ref.segments.join('.'))?.type;
}

/**
 * Cross-node validation. Expects a structurally valid workflow (see `parseWorkflow`), never throws,
 * and returns every issue found. The workflow is exportable when no issue has level 'error'.
 * Order: workflow-level, then edges, then per-node in `workflow.nodes` order.
 */
export function validateWorkflow(workflow: Workflow): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (issue: ValidationIssue) => issues.push(issue);
  const { nodes, edges } = workflow;

  const infos = nodes.map(analyze);
  const infoById = new Map<string, NodeInfo>();
  for (const info of infos) {
    if (infoById.has(info.node.id)) {
      add({
        level: 'error',
        code: 'node.id-duplicate',
        message: `Duplicate node id "${info.node.id}".`,
        params: { id: info.node.id },
        nodeId: info.node.id,
      });
    } else {
      infoById.set(info.node.id, info);
    }
  }

  const edgeIds = new Set<string>();
  for (const edge of edges) {
    if (edgeIds.has(edge.id)) {
      add({
        level: 'error',
        code: 'edge.id-duplicate',
        message: `Duplicate edge id "${edge.id}".`,
        params: { id: edge.id },
        edgeId: edge.id,
      });
    }
    edgeIds.add(edge.id);
  }

  // Notes and groups share the node id namespace, so a reference root stays unambiguous. They take no
  // part in any other rule: the graph and reference checks below only ever see `nodes`.
  const annotationIds = new Set<string>();
  for (const a of workflow.annotations) {
    if (infoById.has(a.id) || annotationIds.has(a.id)) {
      add({
        level: 'error',
        code: 'annotation.id-duplicate',
        message: `Duplicate id "${a.id}": a node, note or group already uses it.`,
        params: { id: a.id },
        nodeId: a.id,
      });
    }
    annotationIds.add(a.id);
  }
  for (const a of workflow.annotations) {
    if (a.kind !== 'group') continue;
    for (const member of a.members) {
      if (infoById.has(member) || (annotationIds.has(member) && member !== a.id)) continue;
      add({
        level: 'warning',
        code: 'annotation.member-missing',
        message: `Group "${a.title}" lists "${member}", which does not exist. It is dropped on the next save.`,
        params: { title: a.title, member },
        nodeId: a.id,
      });
    }
  }

  // Only edges between existing, distinct nodes take part in graph analysis.
  const adj = buildAdjacency(
    edges.filter(
      (e) =>
        e.source.node !== e.target.node &&
        infoById.has(e.source.node) &&
        infoById.has(e.target.node),
    ),
  );

  const inputIds = nodes.filter((n) => n.type === 'input').map((n) => n.id);
  if (inputIds.length === 0) {
    add({ level: 'error', code: 'graph.no-input', message: 'The workflow has no input node.' });
  }
  if (!nodes.some((n) => n.type === 'output')) {
    add({ level: 'error', code: 'graph.no-output', message: 'The workflow has no output node.' });
  }
  if (workflow.settings.maxIterations === undefined && nodes.some((n) => isInCycle(adj, n.id))) {
    add({
      level: 'warning',
      code: 'graph.cycle-no-limit',
      message: 'The graph has a cycle but settings.maxIterations is not set.',
    });
  }

  // Variables
  const seenVariables = new Set<string>();
  for (const variable of workflow.variables) {
    if (seenVariables.has(variable.name)) {
      add({
        level: 'error',
        code: 'variable.duplicate',
        message: `Duplicate variable "${variable.name}".`,
        params: { name: variable.name },
      });
    }
    seenVariables.add(variable.name);
    if (variable.default !== undefined && !defaultMatchesType(variable.type, variable.default)) {
      add({
        level: 'error',
        code: 'variable.default-type',
        message: `Default of variable "${variable.name}" is not a ${variable.type}.`,
        params: { name: variable.name, type: variable.type },
      });
    }
  }

  // Edges
  const seenEdges = new Set<string>();
  for (const edge of edges) {
    const { source, target } = edge;
    const sourceInfo = infoById.get(source.node);
    const targetInfo = infoById.get(target.node);
    const sides = [
      { ref: source, info: sourceInfo, direction: 'out' as const, role: 'source' },
      { ref: target, info: targetInfo, direction: 'in' as const, role: 'target' },
    ];
    for (const { ref, info, direction, role } of sides) {
      if (!info) {
        add({
          level: 'error',
          code: 'edge.node-missing',
          message: `Edge ${role} node "${ref.node}" does not exist.`,
          params: { kind: role, node: ref.node },
          edgeId: edge.id,
        });
        continue;
      }
      if (!info.ports) continue; // unknown type or invalid config: ports can't be derived
      const portId = resolvePort(ref, direction);
      const port = info.ports.find((p) => p.id === portId);
      if (!port) {
        add({
          level: 'error',
          code: 'edge.port-missing',
          message: `Node "${ref.node}" has no port "${portId}".`,
          params: { node: ref.node, port: portId },
          edgeId: edge.id,
          nodeId: ref.node,
        });
      } else if (port.direction !== direction) {
        add({
          level: 'error',
          code: 'edge.port-direction',
          message: `Port "${portId}" on "${ref.node}" is an ${port.direction} port and can't be an edge ${role}.`,
          params: { port: portId, node: ref.node, kind: `${port.direction}-${role}` },
          edgeId: edge.id,
          nodeId: ref.node,
        });
      }
    }
    if (source.node === target.node) {
      add({
        level: 'error',
        code: 'edge.self-loop',
        message: `Edge connects "${source.node}" to itself.`,
        params: { node: source.node },
        edgeId: edge.id,
        nodeId: source.node,
      });
    }
    const key = [
      source.node,
      resolvePort(source, 'out'),
      target.node,
      resolvePort(target, 'in'),
    ].join('\u0000');
    if (seenEdges.has(key)) {
      add({ level: 'error', code: 'edge.duplicate', message: 'Duplicate edge.', edgeId: edge.id });
    }
    seenEdges.add(key);
  }

  // Reachability
  const fromInputs = new Set<string>(inputIds);
  for (const id of inputIds) for (const r of reachableFrom(adj, id)) fromInputs.add(r);
  const forwardAdj = forwardAdjacency(
    adj,
    inputIds,
    nodes.map((n) => n.id),
  );
  const variableNames = new Set(workflow.variables.map((v) => v.name));
  const variableTypes = new Map(workflow.variables.map((v) => [v.name, v.type] as const));
  const usedVariableNames = new Set<string>();

  // Nodes
  for (const info of infos) {
    const { node, def } = info;
    const nodeId = node.id;

    if (!def) {
      add({
        level: 'warning',
        code: 'node.type-unknown',
        message: `Unknown node type "${node.type}". It is kept as-is.`,
        params: { type: node.type },
        nodeId,
      });
    }
    for (const c of info.configIssues) {
      add({
        level: 'error',
        code: 'node.config-invalid',
        message: c.message,
        nodeId,
        path: c.path || undefined,
      });
    }
    if (def && info.config !== undefined) {
      for (const rule of def.validate?.(info.config) ?? []) {
        add({
          level: rule.level ?? 'error',
          code: rule.code ? `node.${rule.code}` : 'node.rule',
          message: rule.message,
          params: rule.params,
          nodeId,
          path: rule.path,
        });
      }
      for (const field of def.templatedFields(info.config)) {
        const { refs, errors } = parseReferences(field.value);
        for (const err of errors) {
          add({
            level: 'error',
            code: 'ref.syntax',
            message: `${err.raw}: ${err.message}`,
            params: { ref: err.raw, kind: err.kind, body: err.body },
            nodeId,
            path: field.path,
          });
        }
        for (const ref of refs) {
          const where = { nodeId, path: field.path };
          if (ref.root === VARS_ROOT) {
            if (ref.segments.length === 0 || !variableNames.has(ref.segments[0]!)) {
              add({
                level: 'error',
                code: 'ref.unknown-variable',
                message: `${ref.raw}: variable is not declared.`,
                params: { ref: ref.raw },
                ...where,
              });
            } else {
              usedVariableNames.add(ref.segments[0]!);
            }
            continue;
          }
          const target = infoById.get(ref.root);
          if (!target) {
            add({
              level: 'error',
              code: 'ref.unknown-root',
              message: `${ref.raw}: node "${ref.root}" does not exist.`,
              params: { ref: ref.raw, root: ref.root },
              ...where,
            });
            continue;
          }
          if (!canReach(adj, ref.root, nodeId)) {
            add({
              level: 'error',
              code: 'ref.not-upstream',
              message: `${ref.raw}: "${ref.root}" is not upstream of "${nodeId}".`,
              params: { ref: ref.raw, root: ref.root, node: nodeId },
              ...where,
            });
            continue;
          }
          // Same cycle, and the target only reaches this node by going round the loop: it hasn't run yet this pass.
          if (canReach(adj, nodeId, ref.root) && !canReach(forwardAdj, ref.root, nodeId)) {
            add({
              level: 'warning',
              code: 'ref.backward',
              message: `${ref.raw}: resolves to the previous iteration of "${ref.root}" when it hasn't run yet in this pass.`,
              params: { ref: ref.raw, root: ref.root },
              ...where,
            });
          }
          if (target.def && target.config !== undefined) {
            const declared = target.def.outputPaths(target.config);
            if (declared !== 'any' && !isKnownPath(declared, ref.segments)) {
              add({
                level: 'error',
                code: 'ref.unknown-path',
                message: `${ref.raw}: "${ref.root}" has no output "${ref.segments.join('.')}".`,
                params: { ref: ref.raw, root: ref.root, path: ref.segments.join('.') },
                ...where,
              });
            }
          }
        }
        // condition.when's numeric operators (>, >=, <, <=) are unambiguous: a whole-reference operand
        // declared string or boolean can never be a meaningful numeric comparison. json and unresolved
        // types never warn (see the spec's Non-goals: no false positives from opaque shapes).
        if (node.type === 'condition' && /^branches\[\d+\]\.when$/.test(field.path)) {
          const comparison = parseComparison(field.value);
          if (comparison.operator !== undefined && NUMERIC_OPERATORS.has(comparison.operator)) {
            for (const operand of [comparison.left, comparison.right]) {
              const type = wholeReferenceType(operand, infoById, variableTypes);
              if (type === 'string' || type === 'boolean') {
                add({
                  level: 'warning',
                  code: 'ref.type-mismatch',
                  message: `${operand}: "${comparison.operator}" is a numeric comparison, but this reference is declared ${type}.`,
                  params: { operand, operator: comparison.operator, type },
                  nodeId,
                  path: field.path,
                });
              }
            }
          }
        }
      }
    }

    if (inputIds.length > 0 && !fromInputs.has(nodeId)) {
      add({
        level: 'warning',
        code: 'graph.unreachable',
        message: `Node "${nodeId}" is not reachable from any input node.`,
        params: { node: nodeId },
        nodeId,
      });
    }
    if (node.type !== 'output' && !edges.some((e) => e.source.node === nodeId)) {
      add({
        level: 'warning',
        code: 'graph.dead-end',
        message: `Node "${nodeId}" has no outgoing edges.`,
        params: { node: nodeId },
        nodeId,
      });
    }
    if (
      node.type === 'map' &&
      !edges.some((e) => e.target.node === nodeId && resolvePort(e.target, 'in') === 'next')
    ) {
      add({
        level: 'warning',
        code: 'map-unclosed',
        message: `Map node "${nodeId}" has no edge into its "next" port: the loop has no way to advance.`,
        params: { node: nodeId },
        nodeId,
      });
    }
    for (const port of info.ports ?? []) {
      if (port.direction !== 'out' || !port.branch) continue;
      const wired = edges.some(
        (e) => e.source.node === nodeId && resolvePort(e.source, 'out') === port.id,
      );
      if (!wired) {
        add({
          level: 'warning',
          code: 'graph.dead-branch',
          message: `Branch "${port.label ?? port.id}" of "${nodeId}" has no outgoing edge: that outcome silently ends the workflow.`,
          params: { branch: port.label ?? port.id, node: nodeId },
          nodeId,
        });
      }
    }
  }

  // Cycles with no exit: group already-known-cyclic nodes into strongly-connected components by mutual
  // reachability, reusing graph.ts's memoized reachableFrom — cheap here because each is cached per node.
  const cyclicIds = nodes.map((n) => n.id).filter((id) => isInCycle(adj, id));
  const sccOf = new Map<string, Set<string>>();
  for (const id of cyclicIds) {
    if (sccOf.has(id)) continue;
    const scc = new Set([
      id,
      ...cyclicIds.filter(
        (other) => other !== id && canReach(adj, id, other) && canReach(adj, other, id),
      ),
    ]);
    for (const member of scc) sccOf.set(member, scc);
  }
  const reportedSccs = new Set<Set<string>>();
  for (const scc of sccOf.values()) {
    if (reportedSccs.has(scc)) continue;
    reportedSccs.add(scc);
    const hasExit = [...scc].some((id) => successors(adj, id).some((next) => !scc.has(next)));
    if (!hasExit) {
      const members = [...scc].join(', ');
      for (const id of scc) {
        add({
          level: 'warning',
          code: 'graph.cycle-no-exit',
          message: `"${id}" is part of a cycle (${members}) with no edge leaving it: this loop can never finish on its own, even with settings.maxIterations set.`,
          params: { node: id, members },
          nodeId: id,
        });
      }
    }
  }

  // Unused variables: usedVariableNames is populated above, inside the templated-field loop.
  for (const variable of workflow.variables) {
    if (!usedVariableNames.has(variable.name)) {
      add({
        level: 'warning',
        code: 'variable.unused',
        message: `Variable "${variable.name}" is declared but never referenced.`,
        params: { name: variable.name },
      });
    }
  }

  return issues;
}
