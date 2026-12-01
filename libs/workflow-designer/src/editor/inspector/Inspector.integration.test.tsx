import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider } from '@xyflow/react';

import { registry } from '../../registry';
import { parseWorkflow } from '@openjcockpit/workflow-designer-core';
import Editor from '../Editor';
import Inspector from './Inspector';
import { loadFixture, node } from './inspectorTestUtils';
import Palette from '../palette/Palette';
import { renderWithStore, workflowStore } from '../editorTestUtils';

beforeEach(() => loadFixture());

function renderApp() {
  renderWithStore(
    <ReactFlowProvider>
      <div style={{ width: 800, height: 600 }}>
        <Palette allowedTypes={null} />
        <Editor />
        <Inspector />
      </div>
    </ReactFlowProvider>,
  );
}
const select = (id: string) => act(() => workflowStore.getState().selectNodes([id]));
const ports = (id: string) =>
  registry
    .get(node(id).type!)!
    .def.ports(node(id).data.config!)
    .map((p) => p.id);

describe('Inspector with the editor', () => {
  it('typing a prompt updates the store without creating issues', () => {
    renderApp();
    select('llm1');
    fireEvent.change(screen.getByLabelText('Prompt'), {
      target: { value: 'Summarize {{input1.ticket}}' },
    });
    expect(node('llm1').data.config!.prompt).toBe('Summarize {{input1.ticket}}');
    expect(workflowStore.getState().issues.filter((i) => i.nodeId === 'llm1')).toEqual([]);
  });

  it('undo restores the previous value shown in a config field', () => {
    renderApp();
    select('llm1');
    const before = node('llm1').data.config!.prompt as string;
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'changed' } });
    act(() => void workflowStore.getState().undo());
    expect(screen.getByLabelText('Prompt')).toHaveValue(before);
  });

  it('deleting a used jev option flags its edge, and re-adding the option clears it', async () => {
    renderApp();
    select('jev1');
    const options = screen.getByRole('group', { name: 'Options' });
    await userEvent.click(within(options).getByRole('button', { name: 'Remove option 1' }));
    expect(ports('jev1')).not.toContain('urgency.high');
    const edge = () => workflowStore.getState().edges.find((e) => e.id === 'e2')!;
    expect(edge().data?.invalid).toBe(true);
    expect(workflowStore.getState().issues.some((i) => i.code === 'edge.port-missing')).toBe(true);
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Options' })).getByRole('button', {
        name: 'Add option',
      }),
    );
    // The new option is `option1`; rename it to the removed id.
    const id = within(screen.getByRole('group', { name: 'Options' }))
      .getAllByLabelText('Id')
      .slice(-1)[0]!;
    await userEvent.clear(id);
    await userEvent.type(id, 'high');
    expect(ports('jev1')).toContain('urgency.high');
    expect(edge().data?.invalid).toBeUndefined();
  });

  it('adding a condition branch adds a port', async () => {
    renderApp();
    act(() => void workflowStore.getState().addNode('condition', { x: 0, y: 0 }));
    const added = workflowStore.getState().nodes.slice(-1)[0]!;
    expect(ports(added.id)).toEqual(['in', 'branch1', 'else']);
    await userEvent.click(screen.getByRole('button', { name: 'Add branch' }));
    expect(ports(added.id)).toEqual(['in', 'branch1', 'branch2', 'else']);
  });

  it('a node added from the palette can be edited and the definition round-trips', async () => {
    renderApp();
    await userEvent.click(screen.getByRole('button', { name: /Prompt/ }));
    const added = workflowStore.getState().nodes.slice(-1)[0]!;
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Hello' } });
    const definition = workflowStore.getState().getDefinition();
    expect(definition.nodes.find((n) => n.id === added.id)!.config).toMatchObject({
      prompt: 'Hello',
    });
    expect(parseWorkflow(JSON.parse(JSON.stringify(definition))).ok).toBe(true);
  });
});
