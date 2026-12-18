import type {
  AgentDefinition,
  SkillCatalogSourceStatus,
  WorkflowExportBundle,
} from '@openjcockpit/api';
import { referenceLabel } from '@openjcockpit/api';
import type { GraphAgentNode } from '@openjcockpit/api';
import type { TFunction } from '@openjcockpit/i18n';

export function toList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function downloadWorkflowBundle(bundle: WorkflowExportBundle) {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'workflow-export.json';
  link.click();
  URL.revokeObjectURL(url);
}

export function describeSourceOutcome(
  source: SkillCatalogSourceStatus,
  t: TFunction<'workflow'>,
): string {
  const name = source.name;
  switch (source.outcome) {
    case 'AUTH_FAILED':
      return t('skills.sourceOutcome.authFailed', {
        name,
        status: source.httpStatus ?? t('skills.sourceOutcome.unknownStatus'),
      });
    case 'TIMEOUT':
      return t('skills.sourceOutcome.timeout', { name });
    case 'UNREACHABLE':
      return t('skills.sourceOutcome.unreachable', { name });
    case 'INVALID_RESPONSE':
      return t('skills.sourceOutcome.invalidResponse', { name });
    case 'BLOCKED_BY_POLICY':
      return t('skills.sourceOutcome.blockedByPolicy', { name });
    case 'CONFIG_ERROR':
      return t('skills.sourceOutcome.configError', { name });
    default:
      return t('skills.sourceOutcome.unknown', { name });
  }
}

export interface OrbAnchorOption {
  nodeId: string;
  label: string;
}

// The agent nodes of the workflow's graph, in execution order: the orb placement dropdown offers exactly
// these and nothing else. An agent missing from the catalogue is labelled by its reference, and an agent
// that appears on several nodes gets the node id appended so the options stay distinguishable.
export function orbAnchorOptions(
  nodes: GraphAgentNode[],
  availableAgents: AgentDefinition[],
  t: TFunction<'api'>,
): OrbAnchorOption[] {
  const byId = new Map(availableAgents.map((agent) => [agent.id, agent]));
  const uses = new Map<string, number>();
  for (const { agentRef } of nodes) uses.set(agentRef, (uses.get(agentRef) ?? 0) + 1);
  return nodes.map(({ nodeId, agentRef }) => {
    const name = byId.get(agentRef)?.name ?? referenceLabel(agentRef, t);
    return { nodeId, label: (uses.get(agentRef) ?? 0) > 1 ? `${name} (${nodeId})` : name };
  });
}
