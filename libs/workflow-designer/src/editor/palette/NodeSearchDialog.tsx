import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';

import { registry } from '../../registry';
import { sameGraphNodes, selectIssues, selectNodes, useWorkflowStore } from '../../store';
import Dialog, { dialogTopClass } from '../shared/Dialog';
import { buildSearchDocs, searchNodes, type SearchDoc } from './nodeSearch';
import { focusNodeElement, useFocusNode } from '../shared/useFocusNode';
import { useUiStore } from '../uiStore';
import styles from './NodeSearchDialog.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

const LIST_ID = 'node-search-list';

/** Cmd/Ctrl+K palette: find a node by id, label, type or text and jump to it. */
export default function NodeSearchDialog() {
  const open = useUiStore((s) => s.searchOpen);
  if (!open) return null;
  return <SearchBody />;
}

function highlight(text: string, ranges: Array<[number, number]>) {
  if (ranges.length === 0) return text;
  const out: Array<string | ReactElement> = [];
  let at = 0;
  ranges.forEach(([from, to], i) => {
    if (from > at) out.push(text.slice(at, from));
    out.push(<mark key={i}>{text.slice(from, to)}</mark>);
    at = to;
  });
  if (at < text.length) out.push(text.slice(at));
  return out;
}

function SearchBody() {
  const { t } = useTranslation('workflowDesigner');
  const setOpen = useUiStore((s) => s.setSearchOpen);
  const nodes = useWorkflowStore(selectNodes, sameGraphNodes);
  const issues = useWorkflowStore(selectIssues);
  const focusNode = useFocusNode();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const docs = useMemo(() => buildSearchDocs(nodes, issues), [nodes, issues]);
  const byId = useMemo(() => new Map(docs.map((d) => [d.id, d] as const)), [docs]);
  // A node deleted while the dialog is open drops out here on the next render.
  const hits = useMemo(
    () => searchNodes(query, docs).filter((h) => byId.has(h.id)),
    [query, docs, byId],
  );
  const current = Math.min(active, Math.max(hits.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [current, hits]);

  const jump = (id: string | undefined) => {
    if (id === undefined || !byId.has(id)) return;
    setOpen(false);
    focusNode(id);
    // Dialog hands focus back to its opener on unmount; the canvas node is the better home.
    focusNodeElement(id);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length === 0) return;
      setActive((current + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : Math.max(hits.length - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      jump(hits[current]?.id);
    }
  };

  return (
    <Dialog
      title={t('search.title')}
      onClose={() => setOpen(false)}
      className={`${dialogTopClass} ${styles.search}`}
      initialFocus='[role="combobox"]'
    >
      <input
        className={styles.input}
        type="text"
        role="combobox"
        aria-label={t('search.find')}
        aria-expanded="true"
        aria-controls={LIST_ID}
        aria-autocomplete="list"
        aria-activedescendant={hits.length > 0 ? `node-search-${current}` : undefined}
        placeholder={t('search.placeholder')}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {hits.length === 0 ? (
        <p className={styles.empty} role="status">
          {t('search.empty')}
        </p>
      ) : (
        <ul
          id={LIST_ID}
          ref={listRef}
          role="listbox"
          aria-label={t('search.nodes')}
          className={styles.list}
        >
          {hits.map((hit, i) => {
            const doc = byId.get(hit.id) as SearchDoc;
            const entry = registry.get(doc.type);
            const title = doc.label ?? doc.id;
            return (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- options are driven by the combobox input's arrow/Enter keys (aria-activedescendant)
              <li
                key={hit.id}
                id={`node-search-${i}`}
                role="option"
                aria-selected={i === current}
                onMouseMove={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => jump(hit.id)}
              >
                <span aria-hidden="true">{entry?.icon ?? '?'}</span>
                <span className={styles.title}>
                  {highlight(
                    title,
                    hit.field === (doc.label !== undefined ? 'label' : 'id') ? hit.ranges : [],
                  )}
                </span>
                {doc.label !== undefined && doc.label !== doc.id && (
                  <span className={styles.id}>
                    {highlight(doc.id, hit.field === 'id' ? hit.ranges : [])}
                  </span>
                )}
                <span className={styles.type}>{doc.typeLabel}</span>
                {doc.level && (
                  <span
                    className={styles.dot}
                    data-level={doc.level}
                    role="img"
                    aria-label={t(
                      doc.level === 'error' ? 'search.hasErrors' : 'search.hasWarnings',
                    )}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
