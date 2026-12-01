import { parseWorkflowJson } from '../../persistence';
import type { Workflow } from '@openjcockpit/workflow-designer-core';

const files = import.meta.glob<string>('../../../examples/*.workflow.json', { query: '?raw', import: 'default', eager: true });

/** Bundled example workflows, sorted by name. Files that fail to parse are skipped. */
export const exampleWorkflows: Workflow[] = Object.values(files)
  .flatMap((text) => {
    const parsed = parseWorkflowJson(text);
    return parsed.ok ? [parsed.workflow] : [];
  })
  .sort((a, b) => a.name.localeCompare(b.name));
