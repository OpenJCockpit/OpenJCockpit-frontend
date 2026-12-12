import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ApiError,
  getWorkflowGraph,
  listWorkflows,
  putWorkflowGraph,
  queryKeys,
} from '@openjcockpit/api';
import { useGraphCatalog } from '@openjcockpit/workflow';
import {
  createWorkflowStore,
  importWorkflowText,
  prepareExport,
  WithWorkflowDesignerTranslations,
  WorkflowDesigner,
  type WorkflowStoreApi,
} from '@openjcockpit/workflow-designer';
import { useTranslation } from '@openjcockpit/i18n';
import { Button, StatusMessage } from '@openjcockpit/ui';
import styles from './GraphDesignerPanel.module.scss';

// One store per workflow, kept for the page's lifetime so unsaved edits survive switching tabs.
const stores = new Map<string, WorkflowStoreApi>();
// The workflow shown last, so returning to the tab restores it with its store.
let lastSelectedId = '';

type Notice = { kind: 'error' | 'info'; text: string } | undefined;

/** Lazy chunk: pulls in the designer, React Flow included, only when the Graph tab opens. */
export default function GraphDesignerPanel() {
  const { t } = useTranslation('workflow');
  const catalog = useGraphCatalog();
  const workflows = useQuery({
    queryKey: queryKeys.workflows,
    queryFn: ({ signal }) => listWorkflows(signal),
  });
  const [selectedId, setSelectedId] = useState(() =>
    stores.has(lastSelectedId) ? lastSelectedId : '',
  );
  const [store, setStore] = useState<WorkflowStoreApi | undefined>(() => stores.get(selectedId));
  const [notice, setNotice] = useState<Notice>();
  const [busy, setBusy] = useState(false);

  async function select(id: string) {
    lastSelectedId = id;
    setSelectedId(id);
    setNotice(undefined);
    if (!id) {
      setStore(undefined);
      return;
    }
    const known = stores.get(id);
    if (known) {
      setStore(known);
      return;
    }
    setBusy(true);
    setStore(undefined);
    try {
      const next = createWorkflowStore();
      const graph = await getWorkflowGraph(id);
      const outcome = importWorkflowText(next, JSON.stringify(graph));
      if (!outcome.ok) {
        setNotice({ kind: 'error', text: t('graph.editor.invalid') });
        return;
      }
      stores.set(id, next);
      setStore(next);
    } catch (error) {
      setNotice(
        error instanceof ApiError && error.status === 404
          ? { kind: 'error', text: t('graph.editor.noGraph') }
          : { kind: 'error', text: t('graph.editor.loadFailed') },
      );
    } finally {
      setBusy(false);
    }
  }

  async function save(current: WorkflowStoreApi) {
    const exported = prepareExport(current);
    if (!exported.ok) {
      setNotice({ kind: 'error', text: t('graph.editor.fixErrors') });
      return;
    }
    setBusy(true);
    try {
      await putWorkflowGraph(selectedId, JSON.parse(exported.text) as Record<string, unknown>);
      setNotice({ kind: 'info', text: t('graph.editor.saved') });
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : t('graph.editor.saveFailed'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <WithWorkflowDesignerTranslations>
      <div className={styles.toolbar}>
        <label className={styles.picker}>
          {t('graph.editor.workflow')}
          <select
            className={styles.select}
            value={selectedId}
            onChange={(e) => void select(e.target.value)}
            disabled={busy}
          >
            <option value="">{t('graph.editor.choose')}</option>
            {(workflows.data ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        {store && (
          <Button variant="primary" onClick={() => void save(store)} disabled={busy}>
            {t('graph.editor.save')}
          </Button>
        )}
        {notice && (
          <StatusMessage variant={notice.kind} role="status">
            {notice.text}
          </StatusMessage>
        )}
      </div>
      {store && <WorkflowDesigner store={store} catalog={catalog} />}
    </WithWorkflowDesignerTranslations>
  );
}
