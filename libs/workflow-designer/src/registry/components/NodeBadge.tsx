import { useContext, useId, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useInternalNode } from '@xyflow/react';

import { NodeActionsContext, useNodeIssues } from '../issues';
import { summarizeIssues } from './issueSummary';
import styles from './NodeBadge.module.scss';

/** Top-right problem count for a node, with a popover of the first few issues. Renders nothing without issues. */
export function NodeBadge({ nodeId }: { nodeId: string }) {
  const issues = useNodeIssues(nodeId);
  const actions = useContext(NodeActionsContext);
  const dragging = useInternalNode(nodeId)?.dragging === true;
  const [open, setOpen] = useState(false);
  const popoverId = useId();

  const summary = summarizeIssues(issues);
  if (!summary || dragging) return null;

  if (!actions) {
    return (
      <span
        role="img"
        aria-label={summary.label}
        className={styles.badge}
        data-level={summary.level}
      >
        {summary.count}
      </span>
    );
  }

  const more = issues.length - summary.top.length;
  const onClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey) actions.showInProblems(nodeId);
    else actions.focusNode(nodeId);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- hover/focus/Escape are delegated from the badge button inside
    <span
      className={`${styles.wrap} nodrag nopan`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        className={styles.badge}
        data-level={summary.level}
        aria-label={summary.label}
        aria-describedby={open ? popoverId : undefined}
        onClick={onClick}
      >
        {summary.count}
      </button>
      {open && (
        <div
          id={popoverId}
          className={styles.popover}
          role="dialog"
          aria-modal="false"
          aria-label={summary.label}
        >
          <ul>
            {summary.top.map((issue, i) => (
              <li key={`${issue.code}:${issue.path ?? ''}:${i}`} data-level={issue.level}>
                <span aria-label={issue.level === 'error' ? 'Error' : 'Warning'}>
                  {issue.level === 'error' ? '✕' : '!'}
                </span>
                <span>
                  {issue.message}
                  {issue.path && <code>{issue.path}</code>}
                </span>
              </li>
            ))}
          </ul>
          {more > 0 && <p>and {more} more</p>}
          <button
            type="button"
            className={styles.link}
            onClick={() => actions.showInProblems(nodeId)}
          >
            Show in Problems
          </button>
        </div>
      )}
    </span>
  );
}
