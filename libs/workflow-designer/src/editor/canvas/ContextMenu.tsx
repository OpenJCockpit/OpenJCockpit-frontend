import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useReactFlow, type Connection, type Edge } from '@xyflow/react';

import { isGroupNode, isWorkflowNode, type AppNode } from '@openjcockpit/workflow-designer-core';
import { connectionCandidates, portsOf, registry, type ConnectCandidateNode } from '../../registry';
import type { Port } from '@openjcockpit/workflow-designer-core';
import {
  selectEdges,
  selectNodes,
  selectSelectedCount,
  useWorkflowStore,
  type RenameResult,
  useWorkflowStoreApi,
} from '../../store';
import { memoryClipboard } from './clipboard';
import { snapPosition } from './grid';
import { groupByCategory, toEntries, V1_PALETTE_TYPES } from '../palette/paletteGroups';
import { formatKeys, SHORTCUTS, type ShortcutId } from '../shared/shortcuts';
import { useEditorActions } from '../hooks/useEditorActions';
import { focusNodeElement } from '../shared/useFocusNode';
import { useUiStore, type ContextMenuState } from '../uiStore';
import styles from './ContextMenu.module.scss';
import formStyles from '../../registry/forms/forms.module.scss';
import { cssVars } from '@openjcockpit/ui';
import { useTranslation, type TFunction } from '@openjcockpit/i18n';
import { connectionMessage } from '../../messages';

const RENAME_ERROR_KEYS = {
  'invalid-id': 'contextMenu.errors.invalidId',
  'duplicate-id': 'contextMenu.errors.duplicateId',
  'not-found': 'contextMenu.errors.notFound',
} as const satisfies Record<Exclude<RenameResult, { ok: true }>['reason'], string>;

const SUBMENU_ARROW = '▸';

const keysOf = (id: ShortcutId) => {
  const keys = SHORTCUTS.find((s) => s.id === id)?.keys;
  return keys ? formatKeys(keys) : undefined;
};

interface Item {
  label: string;
  keys?: string;
  /** Shown as the button's `title` — used for a disabled item's refusal reason. */
  title?: string;
  disabled?: boolean;
  onSelect?(): void;
  submenu?: Array<{ heading: string; items: Item[] }>;
}

/** A leaf (or, with more than one candidate port, a node item with its own port submenu) for one candidate node in a "Connect…" / "Connect to…" menu. */
function connectNodeItem(
  t: TFunction<'workflowDesigner'>,
  candidate: ConnectCandidateNode,
  onPick: (portId: string) => void,
  run: (fn: () => void) => () => void,
): Item {
  if (candidate.ports.length === 1) {
    const port = candidate.ports[0]!;
    return {
      label: candidate.label,
      title: port.message === undefined ? undefined : connectionMessage(t, port),
      disabled: !port.ok,
      onSelect: port.ok ? run(() => onPick(port.id)) : undefined,
    };
  }
  return {
    label: candidate.label,
    submenu: [
      {
        heading: candidate.label,
        items: candidate.ports.map((port) => ({
          label: port.label,
          title: port.message === undefined ? undefined : connectionMessage(t, port),
          disabled: !port.ok,
          onSelect: port.ok ? run(() => onPick(port.id)) : undefined,
        })),
      },
    ],
  };
}

/**
 * The "Connect…" (`fromDirection: 'out'`) or "Connect to…" (`fromDirection: 'in'`) menu item for
 * `fromNodeId`, grouped by its own port when it has more than one. Undefined when there is nothing
 * to connect to, so the caller can leave the entry off the menu entirely.
 */
function buildConnectItem(
  t: TFunction<'workflowDesigner'>,
  label: string,
  fromNodeId: string,
  fromDirection: 'out' | 'in',
  ports: Port[],
  nodes: AppNode[],
  edges: Edge[],
  run: (fn: () => void) => () => void,
  afterConnect: () => void,
  onConnect: (connection: Connection) => void,
): Item | undefined {
  const groups = ports
    .map((port) => ({
      port,
      candidates: connectionCandidates(fromNodeId, port.id, fromDirection, nodes, edges),
    }))
    .filter((g) => g.candidates.length > 0);
  if (groups.length === 0) return undefined;

  const connect = (fromPortId: string, otherNodeId: string, otherPortId: string) => {
    const connection: Connection =
      fromDirection === 'out'
        ? {
            source: fromNodeId,
            sourceHandle: fromPortId,
            target: otherNodeId,
            targetHandle: otherPortId,
          }
        : {
            source: otherNodeId,
            sourceHandle: otherPortId,
            target: fromNodeId,
            targetHandle: fromPortId,
          };
    onConnect(connection);
    afterConnect();
  };
  const itemsFor = (fromPortId: string, candidates: ConnectCandidateNode[]) =>
    candidates.map((c) =>
      connectNodeItem(t, c, (otherPortId) => connect(fromPortId, c.nodeId, otherPortId), run),
    );

  if (groups.length === 1) {
    return {
      label,
      submenu: [{ heading: label, items: itemsFor(groups[0]!.port.id, groups[0]!.candidates) }],
    };
  }
  return {
    label,
    submenu: groups.map(({ port, candidates }) => ({
      heading: port.label ?? port.id,
      items: itemsFor(port.id, candidates),
    })),
  };
}

/** The menu opened by right-click. Renders nothing while `uiStore.contextMenu` is unset. */
export default function ContextMenu() {
  const menu = useUiStore((s) => s.contextMenu);
  return menu ? <OpenMenu menu={menu} /> : null;
}

function OpenMenu({ menu }: { menu: ContextMenuState }) {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const close = useUiStore((s) => s.closeContextMenu);
  const actions = useEditorActions();
  const { screenToFlowPosition } = useReactFlow();
  const selectedCount = useWorkflowStore(selectSelectedCount);
  const nodes = useWorkflowStore(selectNodes);
  const edges = useWorkflowStore(selectEdges);
  const [editing, setEditing] = useState<'id' | 'label'>();
  const rootRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });

  const { kind, id } = menu.target;
  // The node this menu is about: the clicked one, or the only selected one.
  const nodeId = useWorkflowStore(
    (s) =>
      id ??
      (s.nodes.filter((n) => n.selected).length === 1
        ? s.nodes.find((n) => n.selected)?.id
        : undefined),
  );
  const many = kind === 'node' && selectedCount > 1;
  const groupable = useWorkflowStore(
    (s) => s.nodes.filter((n) => n.selected && !isGroupNode(n)).length,
  );
  const groupSelected = useWorkflowStore((s) => s.nodes.some((n) => n.selected && isGroupNode(n)));

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({
      left: Math.max(4, Math.min(menu.x, window.innerWidth - rect.width - 4)),
      top: Math.max(4, Math.min(menu.y, window.innerHeight - rect.height - 4)),
    });
  }, [menu.x, menu.y, editing]);

  // Focus moves in on open and returns on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    rootRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"]), input')
      ?.focus();
    return () => {
      if (opener && document.contains(opener)) opener.focus?.();
    };
  }, [editing]);

  // Closes on outside click, blur, or when the thing it was opened on changes or disappears.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('blur', close);
    const signature = () => {
      const s = workflowStore.getState();
      return `${s.nodes.map((n) => n.id).join(',')}|${s.edges.map((e) => e.id).join(',')}`;
    };
    const opened = signature();
    const unsubscribe = workflowStore.subscribe(() => {
      if (signature() !== opened) close();
    });
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('blur', close);
      unsubscribe();
    };
  }, [workflowStore, close]);

  const run = useCallback(
    (fn: () => void) => () => {
      close();
      fn();
    },
    [close],
  );

  const items: Item[] = useMemo(() => {
    if (kind === 'node') {
      return [
        {
          label: many
            ? t('contextMenu.duplicateMany', { count: selectedCount })
            : t('contextMenu.duplicate'),
          keys: keysOf('duplicate'),
          onSelect: run(actions.duplicate),
        },
        {
          label: many ? t('contextMenu.copyMany', { count: selectedCount }) : t('contextMenu.copy'),
          keys: keysOf('copy'),
          onSelect: run(() => actions.copy()),
        },
        {
          label: many ? t('contextMenu.cutMany', { count: selectedCount }) : t('contextMenu.cut'),
          keys: keysOf('cut'),
          onSelect: run(() => actions.cut()),
        },
        ...(groupable >= 2
          ? [
              {
                label: t('contextMenu.group'),
                keys: keysOf('group'),
                onSelect: run(actions.groupSelection),
              },
            ]
          : []),
        ...(groupSelected
          ? [
              {
                label: t('contextMenu.ungroup'),
                keys: keysOf('ungroup'),
                onSelect: run(actions.ungroupSelection),
              },
            ]
          : []),
        ...(many || !nodeId
          ? []
          : (() => {
              const targetNode = nodes.find((n) => n.id === nodeId);
              if (!targetNode || !isWorkflowNode(targetNode)) return [];
              const ports = portsOf(targetNode) ?? [];
              const outPorts = ports.filter((p) => p.direction === 'out');
              const inPorts = ports.filter((p) => p.direction === 'in');
              const afterConnect = () => focusNodeElement(nodeId);
              const connect =
                outPorts.length > 0
                  ? buildConnectItem(
                      t,
                      t('contextMenu.connect'),
                      nodeId,
                      'out',
                      outPorts,
                      nodes,
                      edges,
                      run,
                      afterConnect,
                      workflowStore.getState().onConnect,
                    )
                  : undefined;
              const connectTo =
                inPorts.length > 0
                  ? buildConnectItem(
                      t,
                      t('contextMenu.connectTo'),
                      nodeId,
                      'in',
                      inPorts,
                      nodes,
                      edges,
                      run,
                      afterConnect,
                      workflowStore.getState().onConnect,
                    )
                  : undefined;
              return [connect, connectTo].filter((item): item is Item => item !== undefined);
            })()),
        ...(many || !nodeId
          ? []
          : [
              { label: t('contextMenu.renameId'), onSelect: () => setEditing('id') },
              {
                label: t('contextMenu.copyId'),
                onSelect: run(() => {
                  const ui = useUiStore.getState();
                  const clipboard: Clipboard | undefined = navigator.clipboard;
                  if (!clipboard) return ui.showNotice(t('contextMenu.copyFailed'));
                  void clipboard.writeText(nodeId).then(
                    () => ui.showNotice(t('contextMenu.copied')),
                    () => ui.showNotice(t('contextMenu.copyFailed')),
                  );
                }),
              },
            ]),
        {
          label: many
            ? t('contextMenu.deleteMany', { count: selectedCount })
            : t('contextMenu.delete'),
          keys: keysOf('delete'),
          onSelect: run(actions.deleteSelection),
        },
      ];
    }
    if (kind === 'edge') {
      return [
        { label: t('contextMenu.editLabel'), onSelect: () => setEditing('label') },
        {
          label: t('contextMenu.deleteEdge'),
          keys: keysOf('delete'),
          onSelect: run(actions.deleteSelection),
        },
      ];
    }
    const at = () => screenToFlowPosition({ x: menu.x, y: menu.y });
    return [
      {
        label: t('contextMenu.addNode'),
        submenu: groupByCategory(toEntries(registry.list(), [], V1_PALETTE_TYPES)).map((g) => ({
          heading: g.label,
          items: g.items.map((entry) => ({
            label: entry.label,
            onSelect: run(() => {
              const position = snapPosition(at(), useUiStore.getState().snapToGrid);
              const id = workflowStore.getState().addNode(entry.type, position, entry.config);
              if (id) {
                focusNodeElement(id);
                useUiStore.getState().showNotice(t('contextMenu.added', { label: entry.label }));
              }
            }),
          })),
        })),
      },
      { label: t('contextMenu.addNote'), onSelect: run(() => actions.addNote(at())) },
      {
        label: t('contextMenu.paste'),
        keys: keysOf('paste'),
        disabled: memoryClipboard.get() === undefined,
        onSelect: run(() => actions.paste(at())),
      },
      {
        label: t('contextMenu.autoLayout'),
        keys: keysOf('layout'),
        onSelect: run(actions.autoLayout),
      },
      { label: t('contextMenu.fitView'), keys: keysOf('fit'), onSelect: run(actions.fitView) },
      {
        label: t('contextMenu.selectAll'),
        keys: keysOf('selectAll'),
        onSelect: run(actions.selectAll),
      },
    ];
  }, [
    workflowStore,
    kind,
    many,
    selectedCount,
    groupable,
    groupSelected,
    nodeId,
    nodes,
    edges,
    actions,
    run,
    screenToFlowPosition,
    menu.x,
    menu.y,
    t,
  ]);

  const position = cssVars({ '--wfd-menu-x': pos.left, '--wfd-menu-y': pos.top });
  if (editing) {
    return (
      <div ref={rootRef} className={styles.menu} {...position}>
        <EditPopover
          mode={editing}
          target={editing === 'id' ? (nodeId ?? '') : (id ?? '')}
          onDone={close}
        />
      </div>
    );
  }
  return (
    <div
      ref={rootRef}
      className={styles.menu}
      {...position}
      onContextMenu={(e) => e.preventDefault()}
    >
      <MenuList items={items} label={t(`contextMenu.actions.${kind}`)} onEscape={close} />
    </div>
  );
}

/** Focus stays on one item at a time (roving), and arrows move it. */
function MenuList({
  items,
  label,
  onEscape,
  onLeave,
}: {
  items: Item[];
  label: string;
  onEscape(): void;
  onLeave?(): void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [sub, setSub] = useState<{ index: number; focus: boolean }>();

  const enabled = () => [
    ...(ref.current?.querySelectorAll<HTMLElement>(
      ':scope > li > [role="menuitem"]:not([aria-disabled="true"])',
    ) ?? []),
  ];
  const move = (to: 'next' | 'prev' | 'first' | 'last') => {
    const list = enabled();
    if (list.length === 0) return;
    const at = list.indexOf(document.activeElement as HTMLElement);
    const next =
      to === 'first'
        ? 0
        : to === 'last'
          ? list.length - 1
          : (at + (to === 'next' ? 1 : list.length - 1)) % list.length;
    list[next]!.focus();
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const index = items.findIndex((_, i) =>
      ref.current?.querySelectorAll(':scope > li')[i]?.contains(document.activeElement),
    );
    const keys: Record<string, () => void> = {
      ArrowDown: () => move('next'),
      ArrowUp: () => move('prev'),
      Home: () => move('first'),
      End: () => move('last'),
      ArrowRight: () => items[index]?.submenu && setSub({ index, focus: true }),
      ArrowLeft: () => {
        if (onLeave) onLeave();
      },
    };
    const handler = keys[e.key];
    if (handler) {
      e.preventDefault();
      e.stopPropagation();
      handler();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (onLeave) onLeave();
      else onEscape();
    }
  };

  return (
    <ul ref={ref} role="menu" aria-label={label} className={styles.list} onKeyDown={onKeyDown}>
      {items.map((item, i) => (
        <li key={item.label} role="none">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            title={item.title}
            aria-disabled={item.disabled || undefined}
            aria-haspopup={item.submenu ? 'menu' : undefined}
            aria-expanded={item.submenu ? sub?.index === i : undefined}
            className={styles.item}
            onMouseEnter={() => setSub(item.submenu ? { index: i, focus: false } : undefined)}
            onClick={() => {
              if (item.disabled) return;
              if (item.submenu) setSub({ index: i, focus: true });
              else item.onSelect?.();
            }}
          >
            <span>{item.label}</span>
            {item.submenu ? (
              <span aria-hidden="true">{SUBMENU_ARROW}</span>
            ) : (
              item.keys && <kbd>{item.keys}</kbd>
            )}
          </button>
          {item.submenu && sub?.index === i && (
            <SubMenu
              groups={item.submenu}
              focus={sub.focus}
              onLeave={() => setSub(undefined)}
              onEscape={onEscape}
              label={item.label}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function SubMenu({
  groups,
  label,
  focus,
  onLeave,
  onEscape,
}: {
  groups: NonNullable<Item['submenu']>;
  label: string;
  focus: boolean;
  onLeave(): void;
  onEscape(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [focus]);
  return (
    <div ref={ref} className={`${styles.menu} ${styles.sub}`}>
      {groups.map((g) => (
        <div key={g.heading}>
          <div className={styles.heading} role="presentation">
            {g.heading}
          </div>
          <MenuList
            items={g.items}
            label={`${label}: ${g.heading}`}
            onEscape={onEscape}
            onLeave={onLeave}
          />
        </div>
      ))}
    </div>
  );
}

/** Inline editor for a node id or an edge label, in place of the menu. */
function EditPopover({
  mode,
  target,
  onDone,
}: {
  mode: 'id' | 'label';
  target: string;
  onDone(): void;
}) {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const initial = useWorkflowStore((s) =>
    mode === 'id'
      ? target
      : typeof s.edges.find((e) => e.id === target)?.label === 'string'
        ? (s.edges.find((e) => e.id === target)?.label as string)
        : '',
  );
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string>();

  const submit = () => {
    const state = workflowStore.getState();
    if (mode === 'label') {
      state.updateEdgeLabel(target, text === '' ? undefined : text);
      return onDone();
    }
    const result = state.renameNode(target, text);
    if (result.ok) return onDone();
    setError(t(RENAME_ERROR_KEYS[result.reason]));
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape handled here for the input inside; the form itself takes no focus
    <form
      className={styles.edit}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onDone();
        }
      }}
    >
      <label>
        {t(mode === 'id' ? 'contextMenu.nodeId' : 'contextMenu.edgeLabel')}
        <input
          value={text}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setError(undefined);
          }}
        />
      </label>
      {error && (
        <div role="alert" className={formStyles.error}>
          {error}
        </div>
      )}
    </form>
  );
}
