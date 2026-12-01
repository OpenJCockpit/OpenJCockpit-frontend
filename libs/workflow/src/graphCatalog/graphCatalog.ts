import type { AgentCatalog, SkillCatalog } from '@openjcockpit/api';
import { linkableAgents } from '../linkableAgents';

/**
 * What the graph designer lets a node pick from. Structurally the designer's `HostCatalog`; kept
 * here so this lib does not import the designer (feature libs cannot depend on each other).
 */
export interface GraphCatalog {
  agents: { ref: string; label: string; description?: string }[];
  skills: { id: string; label: string; description?: string }[];
}

/**
 * Agents are the valid ones of the agent catalog, keyed by their workflow reference. Skills are the
 * local skills, keyed by name like a workflow's `skillNames`. Either may be missing while loading.
 */
export function toGraphCatalog(
  agents: AgentCatalog | undefined,
  skills: SkillCatalog | undefined,
): GraphCatalog {
  return {
    agents: (agents ? linkableAgents(agents) : []).map((agent) => ({
      ref: agent.id,
      label: agent.name,
      ...(agent.description ? { description: agent.description } : {}),
    })),
    skills: (skills?.localSkills ?? []).map((skill) => ({
      id: skill.name,
      label: skill.name,
      ...(skill.description ? { description: skill.description } : {}),
    })),
  };
}
