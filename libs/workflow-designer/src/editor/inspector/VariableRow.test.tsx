import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Variable } from '@openjcockpit/workflow-designer-core';
import type { VariableUse } from '../../store';
import { useWorkflowStore } from '../../store';
import VariableRow from './VariableRow';
import { renderWithStore, workflowStore } from '../editorTestUtils';

const vars = () => workflowStore.getState().variables;

/** Like the dialog: the row's variable comes from the store, so edits flow back in. */
function Connected({
  uses,
  duplicate,
  onGoToNode,
}: {
  uses: VariableUse[];
  duplicate: boolean;
  onGoToNode(nodeId: string): void;
}) {
  const variable = useWorkflowStore((s) => s.variables[0]);
  if (!variable) return null;
  return (
    <ul>
      <VariableRow variable={variable} duplicate={duplicate} uses={uses} onGoToNode={onGoToNode} />
    </ul>
  );
}

function setup(
  variable: Variable,
  { uses = [], duplicate = false }: { uses?: VariableUse[]; duplicate?: boolean } = {},
  inStore = true,
) {
  act(() => workflowStore.getState().setVariables(inStore ? [variable] : []));
  const onGoToNode = vi.fn();
  const utils = renderWithStore(
    inStore ? (
      <Connected uses={uses} duplicate={duplicate} onGoToNode={onGoToNode} />
    ) : (
      <ul>
        <VariableRow
          variable={variable}
          duplicate={duplicate}
          uses={uses}
          onGoToNode={onGoToNode}
        />
      </ul>
    ),
  );
  return { ...utils, onGoToNode, user: userEvent.setup() };
}

describe('VariableRow', () => {
  it('commits nothing when the name or default is left unchanged', async () => {
    const { user } = setup({ name: 'tone', type: 'string', default: 'kind' });
    const before = vars();
    await user.click(screen.getByLabelText('Variable name'));
    await user.tab();
    await user.click(screen.getByLabelText('Default'));
    await user.tab();
    expect(vars()).toBe(before);
  });

  it('reports a rename of a variable the store no longer has', async () => {
    const { user } = setup({ name: 'ghost', type: 'string' }, {}, false);
    const name = screen.getByLabelText('Variable name');
    await user.clear(name);
    await user.type(name, 'other{Enter}');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(name).toHaveAttribute('aria-invalid', 'true');
  });

  it('edits a string default on Enter', async () => {
    const { user } = setup({ name: 'tone', type: 'string', default: 'kind' });
    const input = screen.getByLabelText('Default');
    await user.clear(input);
    await user.type(input, 'terse{Enter}');
    expect(vars()[0]!.default).toBe('terse');
  });

  it('refuses a number default that is not finite', async () => {
    setup({ name: 'limit', type: 'number' });
    const input = screen.getByLabelText('Default');
    // Browsers sanitise a number input to '', so make it a text input to simulate one that doesn't.
    (input as HTMLInputElement).type = 'text';
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    expect(screen.getByRole('status')).toHaveTextContent('Not a number');
    expect(vars()[0]!.default).toBeUndefined();
  });

  it('shows a json default pretty-printed and a boolean as a checkbox with a clear button', async () => {
    const { user, unmount } = setup({ name: 'cfg', type: 'json', default: { a: 1 } });
    expect(screen.getByLabelText('Default')).toHaveValue('{\n  "a": 1\n}');
    unmount();

    const flag = setup({ name: 'flag', type: 'boolean' });
    expect(screen.queryByRole('button', { name: 'Clear default' })).toBeNull();
    await flag.user.click(screen.getByRole('checkbox', { name: 'Default' }));
    expect(vars()[0]!.default).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Clear default' }));
    expect(vars()[0]!.default).toBeUndefined();
  });

  it('follows the store when the variable changes elsewhere', () => {
    setup({ name: 'tone', type: 'string', default: 'kind' });
    act(() =>
      workflowStore.getState().setVariables([{ name: 'mood', type: 'number', default: 3 }]),
    );
    expect(screen.getByLabelText('Variable name')).toHaveValue('mood');
    expect(screen.getByLabelText('Default')).toHaveValue(3);
  });

  it('flags a duplicate name, but not on top of an inline error', async () => {
    const { user } = setup({ name: 'tone', type: 'string' }, { duplicate: true });
    expect(screen.getByRole('alert')).toHaveTextContent('tone');
    const name = screen.getByLabelText('Variable name');
    await user.clear(name);
    await user.type(name, 'Bad Name{Enter}');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('lowercase letters');
  });

  it('lets a pending delete of a used variable be cancelled', async () => {
    const { user, onGoToNode } = setup(
      { name: 'tone', type: 'string' },
      { uses: [{ nodeId: 'llm1', path: 'prompt' }] },
    );
    await user.click(screen.getByRole('button', { name: 'Delete tone' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Delete anyway' })).toBeNull();
    expect(vars()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Used by 1 field' }));
    await user.click(screen.getByRole('button', { name: 'llm1 · prompt' }));
    expect(onGoToNode).toHaveBeenCalledWith('llm1');
  });
});
