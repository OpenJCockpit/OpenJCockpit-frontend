import { useRef, type ChangeEvent } from 'react';

import { useTranslation } from '@openjcockpit/i18n';
import { isGroupNode, isWorkflowNode } from '@openjcockpit/workflow-designer-core';
import { selectIssueCounts, useWorkflowStore, useWorkflowStoreApi } from '../../store';
import { shallow } from 'zustand/shallow';
import ExportMenu from '../persistence/ExportMenu';
import { formatKeys } from '../shared/shortcuts';
import { useAutoLayout } from '../shared/useAutoLayout';
import { useEditorActions } from '../hooks/useEditorActions';
import { useHistoryActions } from '../hooks/useHistoryActions';
import SettingsPopover from '../dialogs/SettingsPopover';
import { useImportFlow } from '../persistence/useImportFlow';
import { useUiStore } from '../uiStore';
import NodeSearchDialog from '../palette/NodeSearchDialog';
import ShortcutsDialog from '../dialogs/ShortcutsDialog';
import VariablesDialog from '../inspector/VariablesDialog';
import styles from './Toolbar.module.scss';

const UNDO_ICON = '↶';
const REDO_ICON = '↷';

export default function Toolbar() {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const name = useWorkflowStore((s) => s.name);
  const canUndo = useWorkflowStore((s) => s.canUndo);
  const canRedo = useWorkflowStore((s) => s.canRedo);
  const history = useHistoryActions();
  const { runAutoLayout, isLaying } = useAutoLayout();
  const nodeCount = useWorkflowStore((s) => s.nodes.filter(isWorkflowNode).length);
  const layoutError = useUiStore((s) => s.layoutError);
  const actions = useEditorActions();
  const groupable = useWorkflowStore(
    (s) => s.nodes.filter((n) => n.selected && !isGroupNode(n)).length,
  );
  const groupSelected = useWorkflowStore((s) => s.nodes.some((n) => n.selected && isGroupNode(n)));

  return (
    <header className={styles.toolbar}>
      <button
        type="button"
        aria-label={t('toolbar.undo')}
        title={t('toolbar.withShortcut', { label: t('toolbar.undo'), keys: formatKeys('Mod+Z') })}
        disabled={!canUndo}
        onMouseDown={(e) => e.preventDefault()}
        onClick={history.undo}
      >
        {UNDO_ICON}
      </button>
      <button
        type="button"
        aria-label={t('toolbar.redo')}
        title={t('toolbar.withShortcut', {
          label: t('toolbar.redo'),
          keys: formatKeys('Mod+Shift+Z'),
        })}
        disabled={!canRedo}
        onMouseDown={(e) => e.preventDefault()}
        onClick={history.redo}
      >
        {REDO_ICON}
      </button>
      <button
        type="button"
        aria-label={t('toolbar.autoLayout')}
        title={t('toolbar.withShortcut', {
          label: t('toolbar.autoLayout'),
          keys: formatKeys('Shift+L'),
        })}
        disabled={nodeCount === 0 || isLaying}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void runAutoLayout()}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="1" y="6" width="4" height="4" rx="1" />
          <rect x="11" y="1.5" width="4" height="4" rx="1" />
          <rect x="11" y="10.5" width="4" height="4" rx="1" />
          <path d="M5 8h2.5M7.5 3.5v9M7.5 3.5H11M7.5 12.5H11" />
        </svg>
      </button>
      {layoutError && (
        <span className={styles.status} role="alert">
          {layoutError}
        </span>
      )}
      <button
        type="button"
        aria-label={t('toolbar.addNote')}
        title={t('toolbar.addNote')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => actions.addNote()}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M2.5 2.5h11v7l-4 4h-7z" />
          <path d="M9.5 13.5v-4h4" />
        </svg>
      </button>
      <button
        type="button"
        aria-label={t('toolbar.group')}
        title={t('toolbar.withShortcut', { label: t('toolbar.group'), keys: formatKeys('Mod+G') })}
        disabled={groupable < 2}
        onMouseDown={(e) => e.preventDefault()}
        onClick={actions.groupSelection}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="1.5" y="1.5" width="13" height="13" rx="2" strokeDasharray="2 2" />
          <rect x="4.5" y="5" width="3" height="3" />
          <rect x="9" y="8.5" width="3" height="3" />
        </svg>
      </button>
      <button
        type="button"
        aria-label={t('toolbar.ungroup')}
        title={t('toolbar.withShortcut', {
          label: t('toolbar.ungroup'),
          keys: formatKeys('Mod+Shift+G'),
        })}
        disabled={!groupSelected}
        onMouseDown={(e) => e.preventDefault()}
        onClick={actions.ungroupSelection}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="1.5" y="1.5" width="5" height="5" />
          <rect x="9.5" y="9.5" width="5" height="5" />
        </svg>
      </button>
      <button
        type="button"
        aria-label={t('toolbar.jump')}
        title={t('toolbar.withShortcut', { label: t('toolbar.jump'), keys: formatKeys('Mod+K') })}
        onClick={() => useUiStore.getState().setSearchOpen(true)}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
      </button>
      <input
        className={styles.name}
        aria-label={t('toolbar.workflowName')}
        value={name}
        onChange={(e) => workflowStore.getState().updateMeta({ name: e.target.value })}
      />
      <FileControls />
      <button
        type="button"
        aria-label={t('toolbar.shortcuts')}
        title={t('toolbar.withShortcut', { label: t('toolbar.shortcuts'), keys: '?' })}
        onClick={() => useUiStore.getState().setShortcutsOpen(true)}
      >
        ?
      </button>
      <SettingsPopover />
      <ShortcutsDialog />
      <NodeSearchDialog />
      <VariablesDialog />
    </header>
  );
}

function FileControls() {
  const { t } = useTranslation('workflowDesigner');
  const counts = useWorkflowStore(selectIssueCounts, shallow);
  const fileInput = useRef<HTMLInputElement>(null);
  const { importText, dialog: importDialog } = useImportFlow();

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) importText(await file.text());
  };

  return (
    <>
      <div className={styles.spacer} />
      <button type="button" onClick={() => fileInput.current?.click()}>
        {t('toolbar.import')}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label={t('toolbar.importFile')}
        onChange={(e) => void onFile(e)}
      />
      <ExportMenu warningCount={counts.warnings} />
      {importDialog}
    </>
  );
}
