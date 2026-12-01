import { useMemo } from 'react';
import { useAgentCatalog } from '../WorkflowDesign/panels/agents/useAgentCatalog';
import { useSkillCatalog } from '../WorkflowDesign/panels/skills/useSkillCatalog';
import { toGraphCatalog, type GraphCatalog } from './graphCatalog';

/** The agent and skill catalogs for the graph designer; empty while loading or when a load fails. */
export function useGraphCatalog(): GraphCatalog {
  const agents = useAgentCatalog().data;
  const skills = useSkillCatalog().data;
  return useMemo(() => toGraphCatalog(agents, skills), [agents, skills]);
}
