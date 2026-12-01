import type { ReactNode } from 'react';

import { IssuesContext } from '../registry';
import { groupIssuesByNode } from './issues';
import { selectIssues } from './selectors';
import { useWorkflowStore } from './useWorkflowStore';

export function IssuesProvider({ children }: { children: ReactNode }) {
  const issues = useWorkflowStore(selectIssues);
  return (
    <IssuesContext.Provider value={groupIssuesByNode(issues)}>{children}</IssuesContext.Provider>
  );
}
