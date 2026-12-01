import { createWorkflowStore } from '../store';
import { fromDefinition, type Workflow } from '@openjcockpit/workflow-designer-core';
import { createAutosave } from './autosave';
import { createLocalStorageBackend } from './backend';
import { importWorkflowText, prepareDiagramExport, prepareExport } from './exportImport';
import { parseWorkflowJson, serializeWorkflow } from './serialize';
import { FakeStorage, fixtureDefinition } from './testUtils';
import type { ActionContext } from './workflowActions';

function setup(def: Workflow = fixtureDefinition()) {
  const storage = new FakeStorage();
  const backend = createLocalStorageBackend(storage);
  const store = createWorkflowStore(fromDefinition(def));
  const autosave = createAutosave(store, backend);
  const ctx: ActionContext = { store, backend, autosave };
  autosave.flush({ force: true }); // the pristine demo is not saved on its own; tests want it listed
  return { storage, backend, store, autosave, ctx };
}

afterEach(() => vi.useRealTimers());

describe('prepareExport', () => {
  it('exports a clean workflow and the text parses back to the definition', () => {
    const { store } = setup();
    const out = prepareExport(store);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const parsed = parseWorkflowJson(out.text);
    expect(parsed.ok && parsed.workflow).toEqual(store.getState().getDefinition());
  });

  it('blocks on errors unless forced', () => {
    const { store } = setup();
    const s = store.getState();
    s.removeNodes(s.nodes.filter((n) => n.type === 'output').map((n) => n.id));
    const blocked = prepareExport(store);
    expect(!blocked.ok && blocked.reason).toBe('has-errors');
    if (!blocked.ok && blocked.reason === 'has-errors') expect(blocked.errorCount).toBeGreaterThan(0);
    expect(prepareExport(store, { force: true }).ok).toBe(true);
  });

  it('exports a workflow with warnings only', () => {
    const { store } = setup();
    store.getState().updateSettings({ maxIterations: undefined });
    const issues = store.getState().issues;
    expect(issues.some((i) => i.level === 'error')).toBe(false);
    expect(prepareExport(store).ok).toBe(true);
  });

  it('cannot export an unrepresentable state, even forced', () => {
    const { store } = setup();
    store.getState().updateMeta({ name: '' });
    expect(prepareExport(store, { force: true })).toMatchObject({ ok: false, reason: 'unrepresentable' });
  });
});

describe('prepareDiagramExport', () => {
  it('exports mermaid and dot text with the right filename suffix', () => {
    const { store } = setup();
    const mermaid = prepareDiagramExport(store, 'mermaid');
    expect(mermaid.ok).toBe(true);
    if (mermaid.ok) {
      expect(mermaid.filename.endsWith('.mermaid.mmd')).toBe(true);
      expect(mermaid.text).toContain('flowchart LR');
    }
    const dot = prepareDiagramExport(store, 'dot');
    expect(dot.ok).toBe(true);
    if (dot.ok) {
      expect(dot.filename.endsWith('.dot')).toBe(true);
      expect(dot.text).toContain('digraph workflow');
    }
  });

  it('is never blocked by validation errors, unlike prepareExport', () => {
    const { store } = setup();
    const s = store.getState();
    s.removeNodes(s.nodes.filter((n) => n.type === 'output').map((n) => n.id));
    expect(store.getState().issues.some((i) => i.level === 'error')).toBe(true);
    expect(prepareDiagramExport(store, 'mermaid').ok).toBe(true);
    expect(prepareDiagramExport(store, 'dot').ok).toBe(true);
  });

  it('cannot export an unrepresentable state', () => {
    const { store } = setup();
    store.getState().updateMeta({ name: '' });
    expect(prepareDiagramExport(store, 'mermaid')).toMatchObject({ ok: false, reason: 'unrepresentable' });
    expect(prepareDiagramExport(store, 'dot')).toMatchObject({ ok: false, reason: 'unrepresentable' });
  });
});

describe('importWorkflowText', () => {
  it('saves and opens a valid file, keeping the previous workflow listed', () => {
    const { ctx, backend, store } = setup();
    const incoming = { ...fixtureDefinition(), id: 'incoming', name: 'Incoming' };
    const out = importWorkflowText(ctx, serializeWorkflow(incoming));
    expect(out).toMatchObject({ ok: true, renamedId: false });
    expect(store.getState().id).toBe('incoming');
    const list = backend.list();
    expect(list.ok && list.value.map((i) => i.id).sort()).toEqual(['incoming', fixtureDefinition().id].sort());
  });

  it('imports an id clash as a copy with a new id', () => {
    const { ctx, backend, store } = setup();
    const original = store.getState().id;
    const out = importWorkflowText(ctx, serializeWorkflow(fixtureDefinition()));
    expect(out).toMatchObject({ ok: true, renamedId: true });
    expect(store.getState().id).not.toBe(original);
    expect(store.getState().name).toBe(fixtureDefinition().name);
    const list = backend.list();
    expect(list.ok && list.value).toHaveLength(2);
  });

  it('changes nothing for a bad file', () => {
    const { ctx, storage, store } = setup();
    const before = store.getState();
    const calls = storage.setItemCalls;
    const out = importWorkflowText(ctx, '{nope');
    expect(out).toMatchObject({ ok: false, source: 'parse' });
    expect(store.getState()).toBe(before);
    expect(storage.setItemCalls).toBe(calls);
  });

  it('keeps unknown node types with a warning, and imports semantic errors', () => {
    const { ctx, store } = setup();
    const def = fixtureDefinition();
    const incoming = {
      ...def,
      id: 'odd',
      nodes: [...def.nodes.filter((n) => n.type !== 'output'), { id: 'm', type: 'mystery', join: 'any' as const, config: {} }],
    };
    const out = importWorkflowText(ctx, serializeWorkflow(incoming));
    expect(out.ok).toBe(true);
    const issues = store.getState().issues;
    expect(issues.some((i) => i.code === 'node.type-unknown' && i.level === 'warning')).toBe(true);
    expect(issues.some((i) => i.level === 'error')).toBe(true);
  });

  it('flags a file with no layout', () => {
    const { ctx } = setup();
    const noUi: Record<string, unknown> = { ...fixtureDefinition(), id: 'nolayout' };
    delete noUi.ui;
    const out = importWorkflowText(ctx, JSON.stringify(noUi));
    expect(out).toMatchObject({ ok: true, noLayout: true });
  });
});
