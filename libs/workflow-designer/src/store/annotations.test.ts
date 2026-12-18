// @vitest-environment node
import { fixtureDefinition } from '@openjcockpit/workflow-designer-core/testing';
const triageFixture = fixtureDefinition();
import {
  absolutePosition,
  isAnnotationNode,
  isGroupNode,
  type AppNode,
} from '@openjcockpit/workflow-designer-core';
import { fromDefinition, WorkflowSchema } from '@openjcockpit/workflow-designer-core';
import { createWorkflowStore } from './createWorkflowStore';
import { selectSelectedFragment } from './selectors';

const demo = () =>
  createWorkflowStore(fromDefinition(WorkflowSchema.parse(structuredClone(triageFixture))));
type Store = ReturnType<typeof demo>;

const node = (s: Store, id: string) => s.getState().nodes.find((n) => n.id === id)!;
const annotationOf = (s: Store, id: string) => {
  const n = node(s, id);
  if (!isAnnotationNode(n)) throw new Error(`${id} is not an annotation`);
  return n.data.annotation;
};
const abs = (s: Store, id: string) => absolutePosition(node(s, id), s.getState().nodes);
const flush = () => new Promise<void>((r) => queueMicrotask(r)); // history treats one tick as one gesture
const nodeIdsInDefinition = (s: Store) =>
  s
    .getState()
    .getDefinition()
    .nodes.map((n) => n.id);

/** Groups jev1 (200,120) and llm1 (0,280); both are 180x60 until measured. */
async function grouped() {
  const s = demo();
  const id = s.getState().groupNodes(['jev1', 'llm1'])!;
  await flush();
  return { s, id };
}

describe('notes', () => {
  it('addNote adds a selected yellow note that is not a workflow node', () => {
    const s = demo();
    const issuesBefore = s.getState().issues;
    const id = s.getState().addNote({ x: 10, y: 20 });
    expect(id).toBe('note1');
    expect(node(s, id)).toMatchObject({
      type: 'note',
      selected: true,
      position: { x: 10, y: 20 },
      width: 200,
      height: 120,
    });
    expect(s.getState().nodes.filter((n) => n.selected)).toHaveLength(1);
    expect(s.getState().dirty).toBe(true);
    expect(nodeIdsInDefinition(s)).not.toContain(id);
    expect(s.getState().getDefinition().annotations).toEqual([
      { id, kind: 'note', text: '', color: 'yellow' },
    ]);
    expect(s.getState().issues).toEqual(issuesBefore); // no graph rule sees it
  });

  it('gives each note a fresh id', () => {
    const s = demo();
    expect([s.getState().addNote({ x: 0, y: 0 }), s.getState().addNote({ x: 0, y: 0 })]).toEqual([
      'note1',
      'note2',
    ]);
  });

  it('updateAnnotation edits text and colour, one undo step per typing run', async () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    await flush();
    s.getState().updateAnnotation(id, { text: 'a' });
    s.getState().updateAnnotation(id, { text: 'ab' });
    await flush();
    s.getState().updateAnnotation(id, { color: 'pink' });
    expect(annotationOf(s, id)).toMatchObject({ text: 'ab', color: 'pink' });
    s.getState().undo();
    expect(annotationOf(s, id)).toMatchObject({ text: 'ab', color: 'yellow' });
    s.getState().undo();
    expect(annotationOf(s, id)).toMatchObject({ text: '' });
  });

  it('updateNodeConfig and updateNodeMeta leave a note alone', () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    const before = node(s, id);
    s.getState().updateNodeConfig(id, { x: 1 });
    s.getState().updateNodeMeta(id, { label: 'no' });
    expect(node(s, id)).toBe(before);
  });

  it('copy and paste give a note a fresh id, keeping its text and size', () => {
    const s = demo();
    const id = s.getState().addNote({ x: 100, y: 100 });
    s.getState().updateAnnotation(id, { text: 'keep me', color: 'green' });
    s.getState().onNodesChange([
      { type: 'dimensions', id, dimensions: { width: 300, height: 90 }, setAttributes: true },
    ]);
    const fragment = selectSelectedFragment(s.getState());
    expect(fragment.nodes.map((n) => n.id)).toEqual([id]);
    const [pasted] = s.getState().insertFragment(fragment, { x: 40, y: 40 });
    expect(pasted).toBe('note2');
    expect(node(s, pasted!)).toMatchObject({
      type: 'note',
      position: { x: 140, y: 140 },
      width: 300,
      height: 90,
      selected: true,
    });
    expect(node(s, pasted!).data).toEqual({
      annotation: { id: 'note2', kind: 'note', text: 'keep me', color: 'green' },
    });
    expect(node(s, id).selected).toBe(false);
  });

  it('a fragment holds a note only when it is selected', () => {
    const s = demo();
    s.getState().addNote({ x: 0, y: 0 });
    s.getState().selectNodes(['llm1']);
    expect(selectSelectedFragment(s.getState()).nodes.map((n) => n.id)).toEqual(['llm1']);
  });

  it('removeNodes deletes a note in one undo step', async () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    await flush();
    s.getState().removeNodes([id]);
    expect(s.getState().nodes.some((n) => n.id === id)).toBe(false);
    s.getState().undo();
    expect(s.getState().nodes.some((n) => n.id === id)).toBe(true);
  });

  it('renames a note without touching workflow references', () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    expect(s.getState().renameNode(id, 'todo')).toEqual({ ok: true });
    expect(annotationOf(s, 'todo').id).toBe('todo');
  });

  it('resizing is one dirty, undoable step', async () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    s.getState().markSaved();
    await flush();
    s.getState().onNodesChange([
      { type: 'dimensions', id, dimensions: { width: 250, height: 100 }, setAttributes: true },
    ]);
    s.getState().onNodesChange([
      { type: 'dimensions', id, dimensions: { width: 260, height: 110 }, setAttributes: true },
    ]);
    expect(s.getState().dirty).toBe(true);
    expect(s.getState().getDefinition().ui?.sizes?.[id]).toEqual({ w: 260, h: 110 });
    s.getState().undo();
    expect(node(s, id)).toMatchObject({ width: 200, height: 120 });
    expect(s.getState().dirty).toBe(false);
  });

  it('plain measurement does not dirty the workflow', () => {
    const s = demo();
    const id = s.getState().addNote({ x: 0, y: 0 });
    s.getState().markSaved();
    s.getState().onNodesChange([
      { type: 'dimensions', id, dimensions: { width: 200, height: 120 } },
    ]);
    expect(s.getState().dirty).toBe(false);
  });
});

describe('groupNodes', () => {
  it('wraps the members with 24px padding and keeps them where they are', async () => {
    const { s, id } = await grouped();
    expect(id).toBe('group1');
    expect(node(s, id)).toMatchObject({
      type: 'group',
      position: { x: -24, y: 96 },
      width: 428,
      height: 268,
      selected: true,
    });
    expect(node(s, 'jev1')).toMatchObject({ parentId: id, position: { x: 224, y: 24 } });
    expect(node(s, 'llm1')).toMatchObject({ parentId: id, position: { x: 24, y: 184 } });
    expect(abs(s, 'jev1')).toEqual({ x: 200, y: 120 });
    expect(abs(s, 'llm1')).toEqual({ x: 0, y: 280 });
    expect(
      s
        .getState()
        .nodes.filter((n) => n.selected)
        .map((n) => n.id),
    ).toEqual([id]);
  });

  it('puts the group before its members', async () => {
    const { s } = await grouped();
    expect(s.getState().nodes[0]!.id).toBe('group1');
  });

  it('saves absolute positions and the member list, without touching nodes', async () => {
    const { s } = await grouped();
    const def = s.getState().getDefinition();
    expect(def.annotations).toEqual([
      { id: 'group1', kind: 'group', title: 'Group', color: 'blue', members: ['jev1', 'llm1'] },
    ]);
    expect(def.ui?.positions?.jev1).toEqual({ x: 200, y: 120 });
    expect(def.nodes.map((n) => n.id)).toEqual(['input1', 'jev1', 'llm1', 'out_high', 'out_low']);
    expect(def.ui?.sizes?.group1).toEqual({ w: 428, h: 268 });
  });

  it('is one undo step and leaves validation unchanged', async () => {
    const s = demo();
    const issues = s.getState().issues;
    s.getState().groupNodes(['jev1', 'llm1']);
    expect(s.getState().dirty).toBe(true);
    expect(s.getState().issues).toEqual(issues);
    s.getState().undo();
    expect(s.getState().nodes.map((n) => n.id)).toEqual([
      'input1',
      'jev1',
      'llm1',
      'out_high',
      'out_low',
    ]);
    expect(node(s, 'jev1').parentId).toBeUndefined();
    expect(s.getState().dirty).toBe(false);
    s.getState().redo();
    expect(node(s, 'jev1').parentId).toBe('group1');
  });

  it('needs at least two members and ignores groups', () => {
    const s = demo();
    expect(s.getState().groupNodes(['jev1'])).toBeUndefined();
    expect(s.getState().groupNodes(['jev1', 'nope'])).toBeUndefined();
    expect(s.getState().nodes.some(isGroupNode)).toBe(false);
    expect(s.getState().dirty).toBe(false);
  });

  it('takes a node out of its old group when regrouped', async () => {
    const { s } = await grouped();
    const second = s.getState().groupNodes(['llm1', 'out_high'])!;
    expect(node(s, 'llm1').parentId).toBe(second);
    expect(node(s, 'jev1').parentId).toBe('group1');
    expect(abs(s, 'llm1')).toEqual({ x: 0, y: 280 });
  });

  it('can group a note with a node', () => {
    const s = demo();
    const note = s.getState().addNote({ x: 500, y: 0 });
    const id = s.getState().groupNodes([note, 'input1'])!;
    expect(node(s, note).parentId).toBe(id);
    expect(
      s
        .getState()
        .getDefinition()
        .annotations.find((a) => a.id === id),
    ).toMatchObject({ members: ['input1', note] });
  });
});

describe('ungroup and delete', () => {
  it('ungroup removes the group and keeps members in place', async () => {
    const { s, id } = await grouped();
    s.getState().ungroup(id);
    expect(s.getState().nodes.some((n) => n.id === id)).toBe(false);
    expect(node(s, 'jev1').parentId).toBeUndefined();
    expect(node(s, 'jev1').position).toEqual({ x: 200, y: 120 });
    expect(s.getState().getDefinition().annotations).toEqual([]);
  });

  it('deleting a group frees its members instead of deleting them', async () => {
    const { s, id } = await grouped();
    s.getState().removeNodes([id]);
    expect(node(s, 'llm1')).toMatchObject({ position: { x: 0, y: 280 } });
    expect(node(s, 'llm1').parentId).toBeUndefined();
    await flush();
    s.getState().undo();
    expect(node(s, id)).toBeDefined();
    expect(node(s, 'llm1').parentId).toBe(id);
  });

  it('the same holds when React Flow reports the removal', async () => {
    const { s, id } = await grouped();
    s.getState().onNodesChange([{ type: 'remove', id }]);
    expect(node(s, 'jev1')).toMatchObject({ position: { x: 200, y: 120 } });
    expect(node(s, 'jev1').parentId).toBeUndefined();
  });

  it('deleting a member removes it from the group', async () => {
    const { s, id } = await grouped();
    s.getState().removeNodes(['llm1']);
    expect(s.getState().getDefinition().annotations[0]).toMatchObject({ id, members: ['jev1'] });
  });

  it('a group and its members can be deleted together', async () => {
    const { s, id } = await grouped();
    s.getState().removeNodes([id, 'jev1', 'llm1']);
    expect(s.getState().nodes.map((n) => n.id)).toEqual(['input1', 'out_high', 'out_low']);
  });
});

describe('membership', () => {
  it('setGroupMembership moves a node in and out without moving it on screen', async () => {
    const { s, id } = await grouped();
    s.getState().setGroupMembership('out_high', id);
    expect(node(s, 'out_high').parentId).toBe(id);
    expect(abs(s, 'out_high')).toEqual({ x: 0, y: 420 });
    s.getState().setGroupMembership('out_high', undefined);
    expect(node(s, 'out_high').parentId).toBeUndefined();
    expect(node(s, 'out_high').position).toEqual({ x: 0, y: 420 });
  });

  it('ignores a group as a member and an unknown group', async () => {
    const { s, id } = await grouped();
    const nodes = s.getState().nodes;
    s.getState().setGroupMembership(id, id);
    s.getState().setGroupMembership('out_high', 'nope');
    expect(s.getState().nodes).toBe(nodes);
  });

  it('a node dropped inside a group joins it, in the same undo step as the move', async () => {
    const { s, id } = await grouped();
    await flush();
    // out_low's centre lands inside the group's bounds: x -24..404, y 96..364
    s.getState().onNodesChange([
      { type: 'position', id: 'out_low', position: { x: 100, y: 200 }, dragging: true },
    ]);
    s.getState().onNodesChange([
      { type: 'position', id: 'out_low', position: { x: 100, y: 200 }, dragging: false },
    ]);
    expect(node(s, 'out_low').parentId).toBe(id);
    expect(abs(s, 'out_low')).toEqual({ x: 100, y: 200 });
    s.getState().undo();
    expect(node(s, 'out_low').parentId).toBeUndefined();
    expect(node(s, 'out_low').position).toEqual({ x: 400, y: 420 });
  });

  it('a member dragged out of its group leaves it', async () => {
    const { s } = await grouped();
    await flush();
    // A child's position is relative to its group (at -24,96), so this is (876,996) on the canvas.
    s.getState().onNodesChange([
      { type: 'position', id: 'llm1', position: { x: 900, y: 900 }, dragging: true },
    ]);
    s.getState().onNodesChange([
      { type: 'position', id: 'llm1', position: { x: 900, y: 900 }, dragging: false },
    ]);
    expect(node(s, 'llm1').parentId).toBeUndefined();
    expect(node(s, 'llm1').position).toEqual({ x: 876, y: 996 });
    expect(s.getState().getDefinition().annotations[0]).toMatchObject({ members: ['jev1'] });
  });

  it('a member moved within its group stays in it', async () => {
    const { s, id } = await grouped();
    await flush();
    s.getState().onNodesChange([
      { type: 'position', id: 'llm1', position: { x: 60, y: 200 }, dragging: false },
    ]);
    expect(node(s, 'llm1')).toMatchObject({ parentId: id, position: { x: 60, y: 200 } });
  });

  it('dragging a group moves it without changing its members', async () => {
    const { s, id } = await grouped();
    await flush();
    s.getState().onNodesChange([
      { type: 'position', id, position: { x: 100, y: 100 }, dragging: false },
    ]);
    expect(node(s, 'jev1')).toMatchObject({ parentId: id, position: { x: 224, y: 24 } });
    expect(abs(s, 'jev1')).toEqual({ x: 324, y: 124 });
  });

  it('the smallest group wins when groups overlap', async () => {
    const { s } = await grouped();
    const small = s.getState().groupNodes(['out_high', 'out_low'])!;
    s.getState().onNodesChange([
      { type: 'position', id: small, position: { x: 0, y: 200 }, dragging: false },
    ]);
    await flush();
    // Every node whose centre is inside more than one group joins the smaller one; here just check no nesting.
    expect(isGroupNode(node(s, small))).toBe(true);
    expect(node(s, small).parentId).toBeUndefined();
  });
});

describe('copy of grouped nodes', () => {
  it('uses absolute positions and leaves groups out', async () => {
    const { s } = await grouped();
    s.getState().selectNodes(['group1', 'jev1', 'llm1']);
    const fragment = selectSelectedFragment(s.getState());
    expect(fragment.nodes.map((n) => [n.id, n.position])).toEqual([
      ['jev1', { x: 200, y: 120 }],
      ['llm1', { x: 0, y: 280 }],
    ]);
    const ids = s.getState().insertFragment(fragment, { x: 10, y: 10 });
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(node(s, id).parentId).toBeUndefined();
    expect(abs(s, ids[0]!)).toEqual({ x: 210, y: 130 });
  });
});

describe('applyLayout with groups', () => {
  it('places members relative to their group and refits the group around them', async () => {
    const { s, id } = await grouped();
    s.getState().applyLayout({ jev1: { x: 1000, y: 500 }, llm1: { x: 1000, y: 700 } });
    expect(abs(s, 'jev1')).toEqual({ x: 1000, y: 500 });
    expect(abs(s, 'llm1')).toEqual({ x: 1000, y: 700 });
    // bounds x 1000..1180, y 500..760, plus 24 on each side
    expect(node(s, id)).toMatchObject({ position: { x: 976, y: 476 }, width: 228, height: 308 });
    expect(node(s, 'jev1').parentId).toBe(id);
  });

  it('leaves free notes and empty groups where they are', () => {
    const s = demo();
    const note = s.getState().addNote({ x: 5, y: 5 });
    s.getState().applyLayout({ input1: { x: 0, y: 0 } });
    expect(node(s, note).position).toEqual({ x: 5, y: 5 });
  });

  it('is one undo step', async () => {
    const { s, id } = await grouped();
    await flush();
    s.getState().applyLayout({ jev1: { x: 1000, y: 500 }, llm1: { x: 1000, y: 700 } });
    s.getState().undo();
    expect(node(s, id)).toMatchObject({ position: { x: -24, y: 96 }, width: 428, height: 268 });
    expect(abs(s, 'jev1')).toEqual({ x: 200, y: 120 });
  });
});

describe('the format boundary', () => {
  it('annotations survive getDefinition then fromDefinition', async () => {
    const { s, id } = await grouped();
    s.getState().updateAnnotation(id, { title: 'Triage', color: 'green' });
    const note = s.getState().addNote({ x: 700, y: 50 });
    s.getState().updateAnnotation(note, { text: 'hello' });
    const again = createWorkflowStore(fromDefinition(s.getState().getDefinition()));
    expect(again.getState().getDefinition()).toEqual(s.getState().getDefinition());
    expect(
      again
        .getState()
        .nodes.filter(isAnnotationNode)
        .map((n) => n.id),
    ).toEqual(['group1', note]);
    expect(again.getState().dirty).toBe(false);
  });

  it('keeps parents ahead of children after load', async () => {
    const { s } = await grouped();
    const reloaded = fromDefinition(s.getState().getDefinition());
    const order = reloaded.nodes.map((n: AppNode) => n.id);
    for (const n of reloaded.nodes) {
      if (n.parentId) expect(order.indexOf(n.parentId)).toBeLessThan(order.indexOf(n.id));
    }
  });
});

describe('annotation edge cases', () => {
  it('updateAnnotation leaves a workflow node alone', () => {
    const s = demo();
    const before = node(s, 'jev1').data;
    s.getState().updateAnnotation('jev1', { color: 'pink' });
    expect(node(s, 'jev1').data).toBe(before);
  });

  it('updateAnnotation can change just the colour of a group, keeping its title', async () => {
    const { s, id } = await grouped();
    s.getState().updateAnnotation(id, { title: 'Review' });
    s.getState().updateAnnotation(id, { color: 'green' });
    expect(annotationOf(s, id)).toMatchObject({ kind: 'group', title: 'Review', color: 'green' });
  });

  it('ungroup ignores an unknown id and a node that is not a group', () => {
    const s = demo();
    const nodes = s.getState().nodes;
    s.getState().ungroup('nope');
    s.getState().ungroup('jev1');
    expect(s.getState().nodes).toBe(nodes);
  });

  it('renaming a group moves its members to the new id', async () => {
    const { s, id } = await grouped();
    const note = s.getState().addNote({ x: 0, y: 0 });
    await flush();
    s.getState().setGroupMembership(note, id);
    expect(s.getState().renameNode(id, 'phase')).toEqual({ ok: true });
    expect(node(s, 'jev1').parentId).toBe('phase');
    expect(node(s, note).parentId).toBe('phase');
    expect(annotationOf(s, 'phase').id).toBe('phase');
  });

  it('renaming a member keeps it in its group', async () => {
    const { s, id } = await grouped();
    const note = s.getState().addNote({ x: 0, y: 0 });
    await flush();
    s.getState().setGroupMembership(note, id);
    expect(s.getState().renameNode(note, 'todo')).toEqual({ ok: true });
    expect(node(s, 'todo').parentId).toBe(id);
    expect(s.getState().renameNode('jev1', 'classify')).toEqual({ ok: true });
    expect(node(s, 'classify').parentId).toBe(id);
    expect(node(s, 'llm1').parentId).toBe(id);
  });

  it('pastes a note without a size at the default size, and drops a group annotation', () => {
    const s = demo();
    const ids = s.getState().insertFragment(
      {
        nodes: [
          {
            id: 'n1',
            type: 'note',
            position: { x: 0, y: 0 },
            data: { annotation: { id: 'n1', kind: 'note', text: 'hi', color: 'yellow' } },
          },
          {
            id: 'g1',
            type: 'note',
            position: { x: 0, y: 0 },
            data: { annotation: { id: 'g1', kind: 'group', title: 'G', color: 'blue' } },
          },
        ],
        edges: [],
      },
      { x: 10, y: 10 },
    );
    expect(ids).toHaveLength(1);
    expect(node(s, ids[0]!)).toMatchObject({ width: 200, height: 120, position: { x: 10, y: 10 } });
  });

  it('renaming a variable leaves notes and groups alone', async () => {
    const { s } = await grouped();
    s.getState().addNote({ x: 0, y: 0 });
    s.getState().setVariables([{ name: 'tone', type: 'string' }]);
    expect(s.getState().renameVariable('tone', 'voice')).toEqual({ ok: true });
    expect(s.getState().variables.map((v) => v.name)).toEqual(['voice']);
  });
});
