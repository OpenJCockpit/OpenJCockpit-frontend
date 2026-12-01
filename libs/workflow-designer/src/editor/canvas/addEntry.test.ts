import { registry } from '../../registry';
import { useUiStore } from '../uiStore';
import { workflowStore } from '../editorTestUtils';
import { addEntry } from './addEntry';

describe('addEntry', () => {
  it('adds a workflow node and announces it', () => {
    const id = addEntry(workflowStore, 'llm', { x: 1, y: 2 });
    expect(workflowStore.getState().nodes.find((n) => n.id === id)?.type).toBe('llm');
    expect(useUiStore.getState().notice?.text).toBe('Added LLM');
  });

  it('adds a note for the note annotation', () => {
    const id = addEntry(workflowStore, 'note', { x: 1, y: 2 });
    expect(workflowStore.getState().nodes.find((n) => n.id === id)?.type).toBe('note');
    expect(useUiStore.getState().notice?.text).toBe('Added Note');
  });

  it('adds nothing for an unknown type', () => {
    const before = workflowStore.getState().nodes;
    useUiStore.getState().clearNotice();
    expect(addEntry(workflowStore, 'nope', { x: 0, y: 0 })).toBeUndefined();
    expect(workflowStore.getState().nodes).toBe(before);
    expect(useUiStore.getState().notice).toBeUndefined();
  });

  it('adds nothing for a palette annotation kind it cannot create', () => {
    vi.spyOn(registry, 'getAnnotation').mockReturnValueOnce({
      kind: 'sticker',
      palette: true,
    } as unknown as ReturnType<typeof registry.getAnnotation>);
    const before = workflowStore.getState().nodes;
    expect(addEntry(workflowStore, 'sticker', { x: 0, y: 0 })).toBeUndefined();
    expect(workflowStore.getState().nodes).toBe(before);
  });
});
