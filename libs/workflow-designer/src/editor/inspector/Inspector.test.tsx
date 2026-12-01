import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';

import type { AppNode } from '@openjcockpit/workflow-designer-core';
import { createRegistry, registry, type ConfigFormProps } from '../../registry';
import { ReferenceContext } from '../../registry/forms/fields/ReferenceContext';
import { useContext } from 'react';
import { defineNodeType } from '@openjcockpit/workflow-designer-core';
import Inspector from './Inspector';
import { loadFixture, node } from './inspectorTestUtils';
import { renderWithStore, workflowStore } from '../editorTestUtils';

beforeEach(() => loadFixture());

const select = (...ids: string[]) => act(() => workflowStore.getState().selectNodes(ids));
const setConfig = (id: string, config: Record<string, unknown>) =>
  act(() => workflowStore.getState().updateNodeConfig(id, config));

describe('Inspector', () => {
  it('Duplicate copies the selected node and selects the copy', async () => {
    renderWithStore(<Inspector />);
    select('llm1');
    const before = workflowStore.getState().nodes.length;
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const { nodes } = workflowStore.getState();
    expect(nodes).toHaveLength(before + 1);
    const copy = nodes.find((n) => n.selected)!;
    expect(copy.id).not.toBe('llm1');
    expect(copy.data.config!).toEqual(node('llm1').data.config!);
    expect(screen.getByLabelText('Id')).toHaveValue(copy.id);
  });

  it('shows a hint for none and for several selected nodes', () => {
    renderWithStore(<Inspector />);
    expect(screen.getByText('Select a node to edit it.')).toBeInTheDocument();
    select('llm1', 'jev1');
    expect(screen.getByText('2 nodes selected. Select one to edit it.')).toBeInTheDocument();
  });

  it('shows header and form for one node, and resets drafts when the selection changes', async () => {
    renderWithStore(<Inspector />);
    select('llm1');
    expect(screen.getByRole('complementary', { name: 'Node inspector' })).toBeInTheDocument();
    expect(screen.getByLabelText('Prompt')).toHaveValue(String(node('llm1').data.config!.prompt));
    await userEvent.type(screen.getByLabelText('Id'), 'x');
    select('out_low');
    expect(screen.getByLabelText('Id')).toHaveValue('out_low');
    expect(screen.getByLabelText('Value')).toBeInTheDocument();
  });

  it('uses the JSON fallback for an unknown type and for a config that fails its schema', () => {
    renderWithStore(<Inspector />);
    select('llm1');
    setConfig('llm1', { provider: 5 });
    expect(screen.getByLabelText('Config (JSON)')).toBeInTheDocument();
    expect(screen.getByText("This config doesn't match the LLM schema.")).toBeInTheDocument();
    act(() => {
      const nodes = workflowStore
        .getState()
        .nodes.map((n) => (n.id === 'llm1' ? { ...n, type: 'mystery' } : n));
      workflowStore.setState({ nodes });
    });
    expect(screen.getByText(/Unknown node type "mystery"/)).toBeInTheDocument();
  });

  it('every built-in type has a form', () => {
    for (const entry of registry.list()) expect(entry.form, entry.def.type).toBeDefined();
  });

  it('keeps unknown config keys through an edit made in a typed form', async () => {
    renderWithStore(<Inspector />);
    setConfig('llm1', { ...node('llm1').data.config!, futureFlag: true });
    select('llm1');
    await userEvent.type(screen.getByLabelText('Prompt'), '!');
    const config = node('llm1').data.config!;
    expect(config.futureFlag).toBe(true);
    expect((config.prompt as string).endsWith('!')).toBe(true);
  });

  it('lists the node issues with a level marker, and inline errors where a field claims them', () => {
    renderWithStore(<Inspector />);
    select('llm1');
    expect(screen.queryByRole('region', { name: 'Problems' })).not.toBeInTheDocument();
    setConfig('llm1', { ...node('llm1').data.config!, temperature: 5 });
    const list = screen.getByRole('region', { name: 'Problems' });
    expect(within(list).getByText('Error')).toBeInTheDocument();
    expect(within(list).getByText(/temperature must be between 0 and 2/)).toBeInTheDocument();
    expect(screen.getByLabelText('Temperature')).toHaveAttribute('aria-invalid', 'true');
  });

  it('takes no focus when a node is selected', () => {
    renderWithStore(<Inspector />);
    select('llm1');
    expect(document.body).toHaveFocus();
  });

  it('does not re-render the body when the node is dragged', () => {
    let renders = 0;
    function Spy(props: ConfigFormProps) {
      renders++;
      return <span hidden>{props.nodeId}</span>;
    }
    const type = defineNodeType({ ...registry.get('output')!.def, type: 'output' });
    const spied = createRegistry(
      [{ ...registry.get('output')!, def: type, form: Spy }],
      registry.fallback,
    );
    renderWithStore(<Inspector registry={spied} />);
    select('out_low');
    const before = renders;
    act(() =>
      workflowStore
        .getState()
        .onNodesChange([
          { type: 'position', id: 'out_low', position: { x: 1, y: 1 }, dragging: true },
        ]),
    );
    expect(renders).toBe(before);
  });

  it('renders the form of a seventh, newly registered type without inspector changes', () => {
    const schema = z.object({ note: z.string() });
    const def = defineNodeType({
      type: 'note',
      label: 'Note',
      configSchema: schema,
      defaultConfig: { note: 'hello' },
      ports: () => [],
      templatedFields: () => [],
      outputPaths: () => [],
    });
    const NoteForm = ({ config }: ConfigFormProps<{ note: string }>) => (
      <p>{`note: ${config.note}`}</p>
    );
    const extended = createRegistry(
      [
        ...registry.list(),
        {
          def,
          component: registry.fallback,
          icon: '✎',
          category: 'logic',
          summary: () => '',
          form: NoteForm,
        },
      ],
      registry.fallback,
    );
    renderWithStore(<Inspector registry={extended} />);
    act(() => {
      const nodes = workflowStore
        .getState()
        .nodes.map((n) =>
          n.id === 'out_low'
            ? ({ ...n, type: 'note', data: { ...n.data, config: { note: 'hello' } } } as AppNode)
            : n,
        );
      workflowStore.setState({ nodes });
    });
    select('out_low');
    expect(screen.getByText('note: hello')).toBeInTheDocument();
  });
});

describe('Inspector annotations and edge cases', () => {
  it('duplicates a selected note from its inspector', async () => {
    renderWithStore(<Inspector />);
    act(() => {
      workflowStore.getState().addNote({ x: 0, y: 0 });
    });
    const before = workflowStore.getState().nodes.length;
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(workflowStore.getState().nodes).toHaveLength(before + 1);
  });

  it('ungroups a selected group from its inspector', async () => {
    renderWithStore(<Inspector />);
    let groupId: string | undefined;
    act(() => {
      groupId = workflowStore.getState().groupNodes(['llm1', 'jev1']);
      workflowStore.getState().selectNodes([groupId!]);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Ungroup' }));
    expect(workflowStore.getState().nodes.some((n) => n.id === groupId)).toBe(false);
  });

  it('shows the raw kind and no form for an annotation the registry does not know', () => {
    const bare = createRegistry([...registry.list()], registry.fallback);
    renderWithStore(<Inspector registry={bare} />);
    act(() => {
      workflowStore.getState().addNote({ x: 0, y: 0 });
    });
    expect(screen.getByText('note')).toBeInTheDocument();
  });

  it('renders nothing for a selected node without a type', () => {
    renderWithStore(<Inspector />);
    act(() => {
      workflowStore.setState({
        nodes: workflowStore
          .getState()
          .nodes.map((n) => (n.id === 'llm1' ? { ...n, type: undefined, selected: true } : n)),
      });
    });
    expect(screen.queryByRole('button', { name: 'Duplicate' })).toBeNull();
  });

  it('lists schema problems under "config" when the whole config is not an object', () => {
    renderWithStore(<Inspector />);
    act(() => {
      workflowStore.setState({
        nodes: workflowStore.getState().nodes.map((n) =>
          n.id === 'llm1'
            ? ({
                ...n,
                selected: true,
                data: { ...n.data, config: 'oops' },
              } as unknown as AppNode)
            : n,
        ),
      });
    });
    expect(screen.getByText(/^config: /)).toBeInTheDocument();
  });

  it('gives forms a reference context that ends the typing run, and ignores edits of a removed node', () => {
    let onChange: ConfigFormProps['onChange'] | undefined;
    function Probe(props: ConfigFormProps) {
      const ctx = useContext(ReferenceContext);
      onChange = props.onChange;
      return (
        <button type="button" onClick={() => ctx?.endTypingRun()}>
          end run
        </button>
      );
    }
    const probed = createRegistry([{ ...registry.get('output')!, form: Probe }], registry.fallback);
    renderWithStore(<Inspector registry={probed} />);
    select('out_low');
    const end = vi.spyOn(workflowStore.getState(), 'endCoalescing');
    act(() => screen.getByRole('button', { name: 'end run' }).click());
    expect(end).toHaveBeenCalled();

    const before = workflowStore.getState().nodes;
    act(() => {
      workflowStore.setState({ nodes: before.filter((n) => n.id !== 'out_low') });
    });
    act(() => onChange?.({ value: 'x' }));
    expect(workflowStore.getState().nodes).toEqual(before.filter((n) => n.id !== 'out_low'));
  });
});
