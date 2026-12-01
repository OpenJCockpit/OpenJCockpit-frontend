import { act, fireEvent, render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import type { ReactNode } from 'react';

import { workflowStore } from '../../store';
import { memoryClipboard, serializeFragment } from '../canvas/clipboard';
import { loadFixture } from '../inspector/inspectorTestUtils';
import { fixtureDefinition, renderWithPersistence } from '../persistence/persistenceTestUtils';
import { setMacOverride } from '../shared/shortcuts';
import ShortcutsDialog from '../dialogs/ShortcutsDialog';
import { useUiStore } from '../uiStore';
import { useShortcuts } from './useShortcuts';

const fitView = vi.fn();
const screenToFlowPosition = vi.fn((p: { x: number; y: number }) => p);
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView, screenToFlowPosition }) };
});

const state = () => workflowStore.getState();
const selectedIds = () => state().nodes.filter((n) => n.selected).map((n) => n.id);

let extra: ReactNode = null;
function Harness() {
  useShortcuts();
  return <>{extra}</>;
}
const mount = () =>
  render(
    <ReactFlowProvider>
      <Harness />
    </ReactFlowProvider>
  );

const key = (k: string, init: KeyboardEventInit = {}, target: Element | Document = document) => {
  const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  act(() => void target.dispatchEvent(event));
  return event;
};

beforeEach(() => {
  setMacOverride(false);
  extra = null;
  fitView.mockClear();
  memoryClipboard.set(undefined);
  act(() => {
    loadFixture();
    useUiStore.setState({ shortcutsOpen: false });
  });
});
afterEach(() => setMacOverride(undefined));

describe('keyboard shortcuts', () => {
  it('Mod+A selects all nodes and Escape clears the selection', () => {
    mount();
    const e = key('a', { ctrlKey: true });
    expect(e.defaultPrevented).toBe(true);
    expect(selectedIds()).toHaveLength(state().nodes.length);
    key('Escape');
    expect(selectedIds()).toEqual([]);
  });

  it('uses Cmd on macOS and ignores Ctrl there', () => {
    setMacOverride(true);
    mount();
    key('a', { ctrlKey: true });
    expect(selectedIds()).toEqual([]);
    key('a', { metaKey: true });
    expect(selectedIds()).toHaveLength(state().nodes.length);
  });

  it('Mod+D duplicates the selection and selects the copy', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    const before = state().nodes.length;
    expect(key('d', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(state().nodes).toHaveLength(before + 1);
    expect(selectedIds()).toEqual(['llm2']);
  });

  it('Mod+D does nothing with an empty selection', () => {
    mount();
    const before = state().nodes;
    key('d', { ctrlKey: true });
    expect(state().nodes).toBe(before);
  });

  it('F fits the view, and ? opens the cheat sheet', () => {
    extra = <ShortcutsDialog />;
    const view = mount();
    key('f');
    expect(fitView).toHaveBeenCalledWith({ padding: 0.2, duration: 200 });
    key('?', { shiftKey: true });
    expect(view.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    expect(view.getByText('Ctrl+S')).toBeInTheDocument();
    fireEvent.keyDown(view.getByRole('dialog'), { key: 'Escape' });
    expect(view.queryByRole('dialog')).toBeNull();
  });

  it('ignores keys typed into text fields, except Mod+S', () => {
    const input = document.body.appendChild(document.createElement('input'));
    const textarea = document.body.appendChild(document.createElement('textarea'));
    mount();
    for (const target of [input, textarea]) {
      key('a', { ctrlKey: true }, target);
      key('f', {}, target);
      key('?', { shiftKey: true }, target);
    }
    expect(selectedIds()).toEqual([]);
    expect(fitView).not.toHaveBeenCalled();
    expect(useUiStore.getState().shortcutsOpen).toBe(false);
    input.remove();
    textarea.remove();
  });

  it('ignores keys while a dialog is open', () => {
    extra = <div role="dialog" />;
    mount();
    key('a', { ctrlKey: true });
    key('f');
    expect(selectedIds()).toEqual([]);
    expect(fitView).not.toHaveBeenCalled();
  });

  it('Mod+S saves now and prevents the browser dialog, even in a text field', () => {
    const { autosave } = renderWithPersistence(
      <ReactFlowProvider>
        <Harness />
      </ReactFlowProvider>,
      fixtureDefinition()
    );
    autosave.stop();
    const flush = vi.spyOn(autosave, 'flush');
    const input = document.body.appendChild(document.createElement('input'));
    const e = key('s', { ctrlKey: true }, input);
    expect(e.defaultPrevented).toBe(true);
    expect(flush).toHaveBeenCalledWith({ force: true });
    input.remove();
  });

  it('Mod+S without persistence still prevents default', () => {
    mount();
    expect(key('s', { ctrlKey: true }).defaultPrevented).toBe(true);
  });
});

describe('undo and redo shortcuts', () => {
  const edit = () => act(() => state().updateMeta({ name: 'Edited' }));
  const original = () => state().name;

  it('Mod+Z undoes, Mod+Shift+Z and Ctrl+Y redo', () => {
    mount();
    const name = original();
    edit();
    expect(key('z', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(state().name).toBe(name);
    expect(key('z', { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(true);
    expect(state().name).toBe('Edited');
    key('z', { ctrlKey: true });
    key('y', { ctrlKey: true });
    expect(state().name).toBe('Edited');
  });

  it('fires from a text field but not while a dialog is open', () => {
    mount();
    const name = original();
    edit();
    const input = document.createElement('input');
    document.body.appendChild(input);
    key('z', { ctrlKey: true }, input);
    expect(state().name).toBe(name);
    edit();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    expect(key('z', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(state().name).toBe('Edited');
    dialog.remove();
    input.remove();
  });

  it('does not prevent default when there is nothing to undo or redo', () => {
    mount();
    expect(key('z', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(key('z', { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(key('y', { ctrlKey: true }).defaultPrevented).toBe(false);
  });
});

describe('clipboard events', () => {
  const clipboard = (text = '') => {
    const setData = vi.fn();
    return { setData, getData: vi.fn(() => text) };
  };
  const copyEvent = (name: 'copy' | 'cut') => {
    const data = clipboard();
    act(() => void fireEvent[name](document, { clipboardData: data }));
    return data;
  };
  const paste = (text = '') => act(() => void fireEvent.paste(document, { clipboardData: clipboard(text) }));

  it('copy writes an enveloped fragment of the selection', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    const data = copyEvent('copy');
    const [type, text] = data.setData.mock.calls[0];
    expect(type).toBe('text/plain');
    expect(JSON.parse(text)).toMatchObject({ kind: 'workflow-graph-designer/fragment', version: 1 });
  });

  it('copy with nothing selected is left to the browser', () => {
    mount();
    const data = copyEvent('copy');
    expect(data.setData).not.toHaveBeenCalled();
  });

  it('round trips copy to paste with new ids and remapped references', () => {
    mount();
    act(() => state().selectAllNodes());
    const data = copyEvent('copy');
    const text = data.setData.mock.calls[0][1] as string;
    const before = state().nodes.length;
    paste(text);
    expect(state().nodes).toHaveLength(before * 2);
    const ids = state().nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    const pasted = state().nodes.filter((n) => n.selected);
    expect(pasted).toHaveLength(before);
    expect(state().edges.length).toBeGreaterThan(0);
  });

  it('cut copies then removes the originals', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    const data = copyEvent('cut');
    expect(data.setData).toHaveBeenCalled();
    expect(state().nodes.some((n) => n.id === 'llm1')).toBe(false);
    paste(data.setData.mock.calls[0][1] as string);
    expect(state().nodes.some((n) => n.id === 'llm1')).toBe(true);
  });

  it('falls back to the in-memory fragment when the clipboard has no usable data', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    copyEvent('copy');
    const before = state().nodes.length;
    paste('some foreign text');
    expect(state().nodes).toHaveLength(before + 1);
  });

  it('ignores foreign and malformed clipboard text when nothing was copied', () => {
    mount();
    const before = state().nodes;
    paste('hello');
    paste(JSON.stringify({ kind: 'workflow-graph-designer/fragment', version: 2, nodes: [], edges: [] }));
    paste(JSON.stringify({ kind: 'workflow-graph-designer/fragment', version: 1, nodes: [{ id: 1 }], edges: [] }));
    expect(state().nodes).toBe(before);
  });

  it('pastes into an empty workflow', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    const text = copyEvent('copy').setData.mock.calls[0][1] as string;
    act(() => state().reset());
    paste(text);
    expect(state().nodes.map((n) => n.id)).toEqual(['llm1']);
  });

  it('staggers repeated pastes of the same content', () => {
    mount();
    act(() => state().selectNodes(['llm1']));
    const text = copyEvent('copy').setData.mock.calls[0][1] as string;
    paste(text);
    paste(text);
    const [a, b] = state().nodes.filter((n) => n.selected || n.id.startsWith('llm')).slice(-2);
    expect(b.position.y - a.position.y).toBe(32);
  });

  it('leaves text fields alone', () => {
    const input = document.body.appendChild(document.createElement('input'));
    mount();
    act(() => state().selectNodes(['llm1']));
    const data = clipboard();
    act(() => void fireEvent.copy(input, { clipboardData: data }));
    expect(data.setData).not.toHaveBeenCalled();
    const before = state().nodes;
    act(() => void fireEvent.paste(input, { clipboardData: clipboard(serializeFragment({ nodes: [], edges: [] })) }));
    expect(state().nodes).toBe(before);
    input.remove();
  });
});
