import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import {
  ReactFlow,
  Background,
  ControlButton,
  Controls,
  MiniMap,
  useConnection,
  useReactFlow,
  type Connection,
  type Edge,
  type OnBeforeDelete,
  type OnConnectEnd,
} from '@xyflow/react';
import { shallow } from 'zustand/shallow';

import '@xyflow/react/dist/style.css';

import { isGroupNode, isWorkflowNode, type AppNode } from '@openjcockpit/workflow-designer-core';
import {
  NodeActionsContext,
  explainConnection,
  nodeTypes,
  registry,
  type NodeActions,
} from '../registry';
import {
  IssuesProvider,
  selectEdges,
  selectNodes,
  useWorkflowStore,
  useWorkflowStoreApi,
} from '../store';
import { ariaLabelForEdge, ariaLabelForNode } from './canvas/accessibleLabels';
import { addEntry } from './canvas/addEntry';
import { NODE_TYPE_MIME, getDraggedEntry } from './canvas/dnd';
import { FIT_VIEW_OPTIONS } from './canvas/fitView';
import { GRID_SIZE, snapPosition } from './canvas/grid';
import ContextMenu from './canvas/ContextMenu';
import Notice from './dialogs/Notice';
import ProblemsPanel from './problems/ProblemsPanel';
import { useAutoLayout } from './shared/useAutoLayout';
import { useFocusNode } from './shared/useFocusNode';
import { useImportFlow } from './persistence/useImportFlow';
import { MINIMAP_POSITIONS, useUiStore } from './uiStore';
import { cssVars } from '@openjcockpit/ui';
import '../styles/reactFlow.scss';
import styles from './Editor.module.scss';
import { connectionMessage } from '../messages';
import { useTranslation } from '@openjcockpit/i18n';

// Stable references: React Flow's StoreUpdater re-syncs these into its internal store whenever the
// *reference* changes, so a literal recreated on every render (e.g. while useConnection() re-renders
// this component on every pointer move) can trip React's nested-update limit.
const SNAP_GRID: [number, number] = [GRID_SIZE, GRID_SIZE];
const PRO_OPTIONS = { hideAttribution: true };

export default function Editor({ children }: { children?: ReactNode }) {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const nodes = useWorkflowStore(selectNodes);
  const edges = useWorkflowStore(selectEdges);
  const labeledNodes = useMemo(
    () => nodes.map((n) => ({ ...n, ariaLabel: ariaLabelForNode(n) })),
    [nodes],
  );
  const labeledEdges = useMemo(
    () => edges.map((e) => ({ ...e, ariaLabel: ariaLabelForEdge(e, nodes) })),
    [edges, nodes],
  );
  const { onNodesChange, onEdgesChange, onConnect } = useWorkflowStore(
    (s) => ({
      onNodesChange: s.onNodesChange,
      onEdgesChange: s.onEdgesChange,
      onConnect: s.onConnect,
    }),
    shallow,
  );
  const { screenToFlowPosition, fitView } = useReactFlow();
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const setSnapToGrid = useUiStore((s) => s.setSnapToGrid);
  const minimapVisible = useUiStore((s) => s.minimapVisible);
  const setMinimapVisible = useUiStore((s) => s.setMinimapVisible);
  const minimapPosition = useUiStore((s) => s.minimapPosition);
  const setMinimapPosition = useUiStore((s) => s.setMinimapPosition);
  const { importText, dialog: importDialog } = useImportFlow();
  const focusNode = useFocusNode();
  const nodeActions = useMemo<NodeActions>(
    () => ({
      focusNode,
      updateAnnotation: (id, patch) => workflowStore.getState().updateAnnotation(id, patch),
      showInProblems: (id) => {
        useUiStore.getState().setProblemsOpen(true);
        requestAnimationFrame(() =>
          document
            .querySelector(`.problems [data-node-id="${CSS.escape(id)}"]`)
            ?.scrollIntoView?.({ block: 'nearest' }),
        );
      },
    }),
    [workflowStore, focusNode],
  );
  const [fileDrag, setFileDrag] = useState(false);
  const dragDepth = useRef(0);

  // Opening or importing another workflow without a saved viewport: show all of it.
  const workflowId = useWorkflowStore((s) => s.id);
  const lastWorkflowId = useRef(workflowId);
  useEffect(() => {
    if (lastWorkflowId.current === workflowId) return;
    lastWorkflowId.current = workflowId;
    if (workflowStore.getState().viewport === undefined) void fitView(FIT_VIEW_OPTIONS);
  }, [workflowStore, workflowId, fitView]);

  // Nodes that arrive without a stored position (the server builds some) all sit at the origin, so
  // two nodes on the same spot mean the graph still needs a layout. Arrange the whole graph once on
  // open; graphs where every node has its own spot are left alone. React Flow measures the
  // nodes while the layout is computing, and `runAutoLayout` drops a result that was overtaken by an
  // edit, so try again (now with measured sizes) until the nodes are spread out.
  const { runAutoLayout } = useAutoLayout();
  const layoutCheckedFor = useRef<unknown>(undefined);
  useEffect(() => {
    if (layoutCheckedFor.current === workflowStore) return;
    layoutCheckedFor.current = workflowStore;
    const isStacked = () => {
      const seen = new Set<string>();
      return workflowStore
        .getState()
        .nodes.filter(isWorkflowNode)
        .some((n) => {
          const key = `${n.position.x},${n.position.y}`;
          if (seen.has(key)) return true;
          seen.add(key);
          return false;
        });
    };
    void (async () => {
      for (let attempt = 0; attempt < 3 && isStacked(); attempt++) {
        if (!(await runAutoLayout())) return;
      }
    })();
  }, [workflowStore, runAutoLayout]);

  // React Flow deletes a group's children with it. Only the group goes, unless the children are selected too.
  const onBeforeDelete = useCallback<OnBeforeDelete<AppNode, Edge>>(
    async ({ nodes: doomed, edges: doomedEdges }) => {
      const selected = new Set(
        workflowStore
          .getState()
          .nodes.filter((n) => n.selected)
          .map((n) => n.id),
      );
      const groups = new Set(doomed.filter(isGroupNode).map((g) => g.id));
      if (groups.size === 0) return { nodes: doomed, edges: doomedEdges };
      const nodes = doomed.filter(
        (n) => !(n.parentId !== undefined && groups.has(n.parentId) && !selected.has(n.id)),
      );
      const kept = new Set(nodes.map((n) => n.id));
      return {
        nodes,
        edges: doomedEdges.filter((e) => e.selected || kept.has(e.source) || kept.has(e.target)),
      };
    },
    [workflowStore],
  );

  const validate = useCallback(
    (connection: Connection | Edge) => {
      const { nodes, edges } = workflowStore.getState();
      return explainConnection(connection, nodes, edges).ok;
    },
    [workflowStore],
  );

  // Releasing on a handle that refused the connection is an error worth explaining. Releasing on empty canvas is a cancel.
  const onConnectEnd = useCallback<OnConnectEnd>(
    (_event, state) => {
      if (
        !state.toHandle ||
        !state.fromHandle ||
        !state.toNode ||
        !state.fromNode ||
        state.isValid !== false
      ) {
        return;
      }
      const { nodes, edges } = workflowStore.getState();
      const verdict = explainConnection(
        {
          source: state.fromNode.id,
          sourceHandle: state.fromHandle.id ?? null,
          target: state.toNode.id,
          targetHandle: state.toHandle.id ?? null,
        },
        nodes,
        edges,
      );
      if (!verdict.ok) useUiStore.getState().showNotice(connectionMessage(t, verdict));
    },
    [workflowStore, t],
  );

  // Notices belong to the workflow they were raised in.
  useEffect(() => useUiStore.getState().clearNotice(), [workflowId]);

  // Right-click selects what it lands on (keeping a multi-selection it is part of), then opens the menu.
  const openMenu = useCallback(
    (e: MouseEvent | ReactMouseEvent, kind: 'node' | 'edge' | 'pane', id?: string) => {
      e.preventDefault();
      const { nodes, selectNodes, selectEdges } = workflowStore.getState();
      if (kind === 'node' && id !== undefined && !nodes.find((n) => n.id === id)?.selected) {
        selectNodes([id]);
      }
      if (kind === 'edge' && id !== undefined) selectEdges([id]);
      useUiStore.getState().openContextMenu({ x: e.clientX, y: e.clientY, target: { kind, id } });
    },
    [workflowStore],
  );
  const closeMenu = useCallback(() => useUiStore.getState().closeContextMenu(), []);

  const connection = useConnection();
  const connectionVerdict =
    connection.inProgress && connection.toHandle && connection.toNode && connection.fromNode
      ? explainConnection(
          {
            source: connection.fromNode.id,
            sourceHandle: connection.fromHandle.id ?? null,
            target: connection.toNode.id,
            targetHandle: connection.toHandle.id ?? null,
          },
          nodes,
          edges,
        )
      : undefined;
  const connectionState = !connection.inProgress
    ? 'none'
    : connection.isValid === false
      ? 'invalid'
      : 'valid';

  // getData is not readable during dragover, so check `types` to tell our drags from files or text.
  const onDragOver = useCallback((e: DragEvent) => {
    const types = e.dataTransfer?.types;
    if (types?.includes(NODE_TYPE_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    } else if (types?.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const endFileDrag = () => {
    dragDepth.current = 0;
    setFileDrag(false);
  };

  const onDrop = useCallback(
    (e: DragEvent) => {
      endFileDrag();
      const file = e.dataTransfer?.files?.[0];
      if (file && (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json')) {
        e.preventDefault();
        void file.text().then(importText);
        return;
      }
      const dragged = e.dataTransfer && getDraggedEntry(e.dataTransfer);
      if (!dragged) return;
      e.preventDefault();
      const variant = registry.get(dragged.type)?.variants?.find((v) => v.id === dragged.variant);
      const position = snapPosition(
        screenToFlowPosition({ x: e.clientX, y: e.clientY }),
        useUiStore.getState().snapToGrid,
      );
      addEntry(workflowStore, dragged.type, position, variant?.config);
    },
    [workflowStore, screenToFlowPosition, importText],
  );

  // A counter avoids flicker: dragenter/dragleave also fire for every child element.
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    dragDepth.current++;
    setFileDrag(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setFileDrag(false);
  };

  return (
    <div className={styles.editor}>
      <div
        className={styles.canvas}
        data-file-drag={fileDrag || undefined}
        data-drop-hint={t('editor.dropHint')}
        data-connection={connectionState}
        onDragEnter={onDragEnter}
        onDragLeave={onDragLeave}
      >
        <IssuesProvider>
          <NodeActionsContext.Provider value={nodeActions}>
            <ReactFlow
              nodes={labeledNodes}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              edges={labeledEdges}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onConnectEnd={onConnectEnd}
              onNodeContextMenu={(e, node) => openMenu(e, 'node', node.id)}
              onSelectionContextMenu={(e) => openMenu(e, 'node')}
              onEdgeContextMenu={(e, edge: Edge) => openMenu(e, 'edge', edge.id)}
              onPaneContextMenu={(e) => openMenu(e, 'pane')}
              deleteKeyCode={['Backspace', 'Delete']}
              onBeforeDelete={onBeforeDelete}
              onMoveStart={closeMenu}
              isValidConnection={validate}
              onDragOver={onDragOver}
              onDrop={onDrop}
              proOptions={PRO_OPTIONS}
              snapToGrid={snapToGrid}
              snapGrid={SNAP_GRID}
              fitView
              fitViewOptions={FIT_VIEW_OPTIONS}
            >
              <Background gap={GRID_SIZE} />
              {/* The controls take the corner the minimap doesn't, so they stay reachable. */}
              <Controls
                position={
                  minimapVisible && minimapPosition === 'bottom-left'
                    ? 'bottom-right'
                    : 'bottom-left'
                }
              >
                <ControlButton
                  aria-label={t('editor.toggleSnap')}
                  aria-pressed={snapToGrid}
                  title={t(snapToGrid ? 'editor.snapOn' : 'editor.snapOff')}
                  onClick={() => setSnapToGrid(!snapToGrid)}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path
                      d="M1 5.5h14M1 10.5h14M5.5 1v14M10.5 1v14"
                      opacity={snapToGrid ? 1 : 0.4}
                    />
                  </svg>
                </ControlButton>
                <ControlButton
                  aria-label={t('editor.toggleMinimap')}
                  aria-pressed={minimapVisible}
                  title={t(minimapVisible ? 'editor.minimapOn' : 'editor.minimapOff')}
                  onClick={() => setMinimapVisible(!minimapVisible)}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <rect x="1.5" y="3" width="13" height="10" opacity={minimapVisible ? 1 : 0.4} />
                    <rect x="8" y="7" width="5" height="4" opacity={minimapVisible ? 1 : 0.4} />
                  </svg>
                </ControlButton>
                {minimapVisible && (
                  <ControlButton
                    aria-label={t('editor.moveMinimap')}
                    title={t('editor.moveMinimapNow', {
                      position: t(`editor.position.${minimapPosition}`),
                    })}
                    onClick={() =>
                      setMinimapPosition(
                        MINIMAP_POSITIONS[
                          (MINIMAP_POSITIONS.indexOf(minimapPosition) + 1) %
                            MINIMAP_POSITIONS.length
                        ]!,
                      )
                    }
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      aria-hidden="true"
                    >
                      <path d="M3 8a5 5 0 0 1 9-3M13 2v3h-3M13 8a5 5 0 0 1-9 3M3 14v-3h3" />
                    </svg>
                  </ControlButton>
                )}
              </Controls>
              {minimapVisible && (
                <MiniMap position={minimapPosition} pannable zoomable nodeStrokeWidth={2} />
              )}
            </ReactFlow>
          </NodeActionsContext.Provider>
        </IssuesProvider>
        {connection.inProgress && connectionVerdict && !connectionVerdict.ok && (
          <div
            className={styles.connectionReason}
            role="status"
            {...cssVars({
              '--wfd-pointer-x': connection.pointer.x,
              '--wfd-pointer-y': connection.pointer.y,
            })}
          >
            {connectionMessage(t, connectionVerdict)}
          </div>
        )}
        <Notice />
        <ContextMenu />
        {children}
      </div>
      <ProblemsPanel />
      {importDialog}
    </div>
  );
}
