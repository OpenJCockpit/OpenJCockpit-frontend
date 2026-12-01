/**
 * The graph designer is behind a flag while it is local-draft only. Same convention as the host's
 * feature flags: a localStorage key set to '1', e.g. in the console.
 */
export const GRAPH_DESIGNER_FLAG = 'openjcockpit.feature.workflowGraph';

export function isGraphDesignerEnabled(): boolean {
  try {
    return window.localStorage.getItem(GRAPH_DESIGNER_FLAG) === '1';
  } catch {
    return false;
  }
}
