import {
  toDefinition,
  validateWorkflow,
  type EditorState,
  type ValidationIssue,
  type Workflow,
} from '@openjcockpit/workflow-designer-core';

export function analyzeDocument(state: EditorState): {
  definition: Workflow | undefined;
  issues: ValidationIssue[];
} {
  let definition: Workflow;
  try {
    definition = toDefinition(state);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      definition: undefined,
      issues: [{ level: 'error', code: 'document.unrepresentable', message }],
    };
  }
  return { definition, issues: validateWorkflow(definition) };
}

export function deriveIssues(state: EditorState): ValidationIssue[] {
  return analyzeDocument(state).issues;
}

const grouped = new WeakMap<ValidationIssue[], Map<string, ValidationIssue[]>>();

export function groupIssuesByNode(issues: ValidationIssue[]): Map<string, ValidationIssue[]> {
  let map = grouped.get(issues);
  if (!map) {
    map = new Map();
    for (const issue of issues) {
      if (issue.nodeId === undefined) continue;
      const list = map.get(issue.nodeId);
      if (list) list.push(issue);
      else map.set(issue.nodeId, [issue]);
    }
    grouped.set(issues, map);
  }
  return map;
}
