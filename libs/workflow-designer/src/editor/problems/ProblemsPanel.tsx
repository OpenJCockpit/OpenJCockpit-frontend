import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { shallow } from 'zustand/shallow';

import {
  selectEdges,
  selectIssueCounts,
  selectIssues,
  selectNodes,
  useWorkflowStore,
} from '../../store';
import { focusTargetOf, issueTarget, sortIssues } from './problems';
import { useUiStore } from '../uiStore';
import { useFocusIssue } from './useFocusIssue';
import { cssVars } from '@openjcockpit/ui';
import styles from './ProblemsPanel.module.scss';

const LIST_ID = 'problems-list';
const MIN_HEIGHT = 80;
const DEFAULT_HEIGHT = 200;
const KEY_STEP = 16;

const clampHeight = (h: number) =>
  Math.round(Math.min(Math.max(h, MIN_HEIGHT), window.innerHeight * 0.7));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function ProblemsPanel() {
  const open = useUiStore((s) => s.problemsOpen);
  const setOpen = useUiStore((s) => s.setProblemsOpen);
  const counts = useWorkflowStore(selectIssueCounts, shallow);
  const issues = useWorkflowStore(selectIssues);
  const nodes = useWorkflowStore(selectNodes);
  const edges = useWorkflowStore(selectEdges);
  const focusIssue = useFocusIssue();
  const [show, setShow] = useState({ error: true, warning: true });
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState('');

  const onResizeStart = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  // The panel is anchored to the bottom, so dragging up (smaller clientY) grows it.
  const onResizeMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const bottom = e.currentTarget.parentElement!.getBoundingClientRect().bottom;
    const headerHeight = e.currentTarget.nextElementSibling!.getBoundingClientRect().height;
    setHeight(clampHeight(bottom - e.clientY - headerHeight));
  };
  const onResizeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    setHeight((h) => clampHeight(h + (e.key === 'ArrowUp' ? KEY_STEP : -KEY_STEP)));
  };

  const sorted = useMemo(() => sortIssues(issues), [issues]);
  const needle = query.trim().toLowerCase();
  const visible = sorted.filter(
    (i) =>
      show[i.level] &&
      (needle === '' ||
        [i.message, i.path, i.code, issueTarget(i, nodes, edges).label].some((text) =>
          text?.toLowerCase().includes(needle),
        )),
  );

  const isSelected = (issue: (typeof issues)[number]) => {
    const target = focusTargetOf(issue, edges);
    if (!target) return false;
    if (target.edgeId) return edges.some((e) => e.id === target.edgeId && e.selected);
    return nodes.some((n) => n.selected && target.nodeIds.includes(n.id));
  };

  // Up/Down/Home/End move focus between rows; Escape closes the panel.
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('li button'));
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1 && e.target !== e.currentTarget) return;
    e.preventDefault();
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? buttons.length - 1
          : Math.min(Math.max(current + (e.key === 'ArrowDown' ? 1 : -1), 0), buttons.length - 1);
    buttons[next]!.focus();
  };

  return (
    <section className={styles.problems} aria-label="Problems">
      {open && (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable separator is the ARIA window-splitter pattern; arrow keys resize it
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize problems panel"
          aria-valuenow={height}
          aria-valuemin={MIN_HEIGHT}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focusable so the splitter is keyboard-resizable
          tabIndex={0}
          className={styles.resize}
          data-dragging={dragging || undefined}
          onPointerDown={onResizeStart}
          onPointerMove={onResizeMove}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onKeyDown={onResizeKey}
        />
      )}
      <div className={styles.header}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={LIST_ID}
          onClick={() => setOpen(!open)}
        >
          Problems
          {!open && (counts.errors > 0 || counts.warnings > 0) && (
            <>
              <span className={styles.hidden}>
                ,{' '}
                {[
                  counts.errors > 0 && plural(counts.errors, 'error'),
                  counts.warnings > 0 && plural(counts.warnings, 'warning'),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
              {counts.errors > 0 && (
                <span aria-hidden className={styles.badge} data-level="error">
                  {counts.errors}
                </span>
              )}
              {counts.warnings > 0 && (
                <span aria-hidden className={styles.badge} data-level="warning">
                  {counts.warnings}
                </span>
              )}
            </>
          )}
        </button>
        {open && (
          <div role="status" className={styles.counts}>
            {(['error', 'warning'] as const).map((level) => (
              <button
                key={level}
                type="button"
                className={styles.chip}
                aria-pressed={show[level]}
                onClick={() => setShow({ ...show, [level]: !show[level] })}
              >
                {level === 'error' ? `Errors ${counts.errors}` : `Warnings ${counts.warnings}`}
              </button>
            ))}
            <input
              type="search"
              className={styles.search}
              aria-label="Filter problems"
              placeholder="Filter…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation();
                  setQuery('');
                }
              }}
            />
          </div>
        )}
      </div>
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keydown delegated from the row buttons inside: arrows move focus, Escape closes */}
      <div
        id={LIST_ID}
        className={styles.body}
        data-open={open}
        data-dragging={dragging || undefined}
        {...cssVars({ '--wfd-problems-height': height })}
        onKeyDown={onListKey}
      >
        {issues.length === 0 ? (
          <p role="status">No problems.</p>
        ) : visible.length === 0 ? (
          <p>No problems match the filter.</p>
        ) : (
          <ul>
            {visible.map((issue, index) => {
              const interactive = focusTargetOf(issue, edges) !== undefined;
              const target = issueTarget(issue, nodes, edges);
              return (
                <li
                  key={`${issue.code}:${issue.nodeId ?? ''}:${issue.edgeId ?? ''}:${issue.path ?? ''}:${index}`}
                >
                  <button
                    type="button"
                    data-code={issue.code}
                    data-node-id={issue.nodeId}
                    data-level={issue.level}
                    aria-current={isSelected(issue) || undefined}
                    aria-disabled={interactive ? undefined : true}
                    onClick={interactive ? () => focusIssue(issue) : undefined}
                  >
                    <span
                      className={styles.icon}
                      aria-label={issue.level === 'error' ? 'Error' : 'Warning'}
                    >
                      {issue.level === 'error' ? '✕' : '!'}
                    </span>
                    <span className={styles.text}>
                      <span className={styles.target}>{target.label}</span>
                      <span>{issue.message}</span>
                      {issue.path && <code>{issue.path}</code>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
