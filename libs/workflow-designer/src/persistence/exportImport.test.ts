import { createWorkflowStore } from '../store';
import { fromDefinition, type Workflow } from '@openjcockpit/workflow-designer-core';
import { importWorkflowText, prepareDiagramExport, prepareExport } from './exportImport';
import { parseWorkflowJson, serializeWorkflow } from './serialize';
import { fixtureDefinition } from './testUtils';

function setup(def: Workflow = fixtureDefinition()) {
  const store = createWorkflowStore(fromDefinition(def));
  return { store };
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
    if (!blocked.ok && blocked.reason === 'has-errors') {
      expect(blocked.errorCount).toBeGreaterThan(0);
    }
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
    expect(prepareExport(store, { force: true })).toMatchObject({
      ok: false,
      reason: 'unrepresentable',
    });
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
    expect(prepareDiagramExport(store, 'mermaid')).toMatchObject({
      ok: false,
      reason: 'unrepresentable',
    });
    expect(prepareDiagramExport(store, 'dot')).toMatchObject({
      ok: false,
      reason: 'unrepresentable',
    });
  });
});

describe('importWorkflowText', () => {
  it('replaces the open workflow with a valid file', () => {
    const { store } = setup();
    const incoming = { ...fixtureDefinition(), id: 'incoming', name: 'Incoming' };
    const out = importWorkflowText(store, serializeWorkflow(incoming));
    expect(out).toEqual({ ok: true, noLayout: false });
    expect(store.getState().id).toBe('incoming');
    expect(store.getState().name).toBe('Incoming');
  });

  it('clears the undo history so the import cannot be half-undone', () => {
    const { store } = setup();
    store.getState().updateMeta({ name: 'Edited' });
    expect(store.getState().canUndo).toBe(true);
    importWorkflowText(store, serializeWorkflow(fixtureDefinition()));
    expect(store.getState().canUndo).toBe(false);
  });

  it('changes nothing for a bad file', () => {
    const { store } = setup();
    const before = store.getState();
    const out = importWorkflowText(store, '{nope');
    expect(out).toMatchObject({ ok: false, source: 'parse' });
    expect(store.getState()).toBe(before);
  });

  it('keeps unknown node types with a warning, and imports semantic errors', () => {
    const { store } = setup();
    const def = fixtureDefinition();
    const incoming = {
      ...def,
      id: 'odd',
      nodes: [
        ...def.nodes.filter((n) => n.type !== 'output'),
        { id: 'm', type: 'mystery', join: 'any' as const, config: {} },
      ],
    };
    const out = importWorkflowText(store, serializeWorkflow(incoming));
    expect(out.ok).toBe(true);
    const issues = store.getState().issues;
    expect(issues.some((i) => i.code === 'node.type-unknown' && i.level === 'warning')).toBe(true);
    expect(issues.some((i) => i.level === 'error')).toBe(true);
  });

  it('flags a file with no layout', () => {
    const { store } = setup();
    const noUi: Record<string, unknown> = { ...fixtureDefinition(), id: 'nolayout' };
    delete noUi.ui;
    expect(importWorkflowText(store, JSON.stringify(noUi))).toEqual({ ok: true, noLayout: true });
  });

  it('does not flag an empty workflow as missing a layout', () => {
    const { store } = setup();
    const empty = { ...fixtureDefinition(), id: 'empty', nodes: [], edges: [] };
    expect(importWorkflowText(store, serializeWorkflow(empty))).toEqual({
      ok: true,
      noLayout: false,
    });
  });
});

describe('non-Error failures', () => {
  const throwing = () => {
    const { store } = setup();
    vi.spyOn(store.getState(), 'getDefinition').mockImplementation(() => {
      throw 'boom';
    });
    return store;
  };

  it('reports a thrown string as the message in both exports', () => {
    const store = throwing();
    expect(prepareExport(store)).toEqual({ ok: false, reason: 'unrepresentable', message: 'boom' });
    expect(prepareDiagramExport(store, 'dot')).toEqual({
      ok: false,
      reason: 'unrepresentable',
      message: 'boom',
    });
  });
});
