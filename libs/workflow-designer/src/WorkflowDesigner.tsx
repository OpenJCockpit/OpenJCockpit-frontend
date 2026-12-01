import { ReactFlowProvider } from '@xyflow/react';

import Toolbar from './editor/canvas/Toolbar';
import Editor from './editor/Editor';
import { useShortcuts } from './editor/hooks/useShortcuts';
import Inspector from './editor/inspector/Inspector';
import Palette from './editor/palette/Palette';
import { EMPTY_CATALOG, HostCatalogProvider, type HostCatalog } from './catalog';
import { WorkflowStoreProvider, type WorkflowStoreApi } from './store';
import styles from './WorkflowDesigner.module.scss';

function Shortcuts() {
  useShortcuts();
  return null;
}

/** The editor chrome: toolbar, palette, canvas and inspector. Needs a WorkflowStoreProvider above it. */
export function DesignerLayout() {
  return (
    <ReactFlowProvider>
      <Shortcuts />
      <div className={styles.root}>
        <Toolbar />
        <div className={styles.body}>
          <Editor>
            <Palette />
            <Inspector />
          </Editor>
        </div>
      </div>
    </ReactFlowProvider>
  );
}

/**
 * The graph workflow designer. The host owns the document: create a store with
 * `createWorkflowStore`, pass it here, and read or subscribe to it to save, load or export.
 */
export function WorkflowDesigner({
  store,
  catalog = EMPTY_CATALOG,
}: {
  store: WorkflowStoreApi;
  /** Agents and skills the host offers. Without it the pickers are empty. */
  catalog?: HostCatalog;
}) {
  return (
    <WorkflowStoreProvider store={store}>
      <HostCatalogProvider catalog={catalog}>
        <DesignerLayout />
      </HostCatalogProvider>
    </WorkflowStoreProvider>
  );
}
