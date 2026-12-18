import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { registry } from '../../registry';
import { loadFixture, node } from '../inspector/inspectorTestUtils';
import NodeHeader from './NodeHeader';
import { renderWithStore, workflowStore } from '../editorTestUtils';

beforeEach(() => loadFixture());

const renderHeader = (id: string) =>
  renderWithStore(<NodeHeader nodeId={id} registry={registry} />);

describe('NodeHeader id', () => {
  it('renames on Enter, rewriting edges and references', async () => {
    renderHeader('input1');
    const input = screen.getByLabelText('Id');
    await userEvent.clear(input);
    await userEvent.type(input, 'start{Enter}');
    const { nodes, edges } = workflowStore.getState();
    expect(nodes.some((n) => n.id === 'start')).toBe(true);
    expect(edges.find((e) => e.id === 'e1')!.source).toBe('start');
    expect(node('jev1').data.config!.state).toBe('{{start.ticket}}');
  });

  it('renames on blur', async () => {
    renderHeader('out_low');
    const input = screen.getByLabelText('Id');
    await userEvent.clear(input);
    await userEvent.type(input, 'done');
    await userEvent.tab();
    expect(workflowStore.getState().nodes.some((n) => n.id === 'done')).toBe(true);
  });

  it('does not rename per keystroke', async () => {
    renderHeader('out_low');
    await userEvent.type(screen.getByLabelText('Id'), 'x');
    expect(workflowStore.getState().nodes.some((n) => n.id === 'out_lowx')).toBe(false);
  });

  it.each([
    ['duplicate id', 'llm1', 'That id is used by another node.'],
    ['invalid id', 'Bad-Id', /lowercase letters/],
  ])('rejects a %s and Escape restores the draft', async (_, text, message) => {
    renderHeader('out_low');
    const before = workflowStore.getState().nodes;
    const input = screen.getByLabelText('Id');
    await userEvent.clear(input);
    await userEvent.type(input, `${text}{Enter}`);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(workflowStore.getState().nodes).toBe(before);
    await userEvent.keyboard('{Escape}');
    expect(input).toHaveValue('out_low');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });
});

describe('NodeHeader label and join', () => {
  it('updates the label per keystroke and removes the key when cleared', async () => {
    renderHeader('jev1');
    const input = screen.getByLabelText('Label');
    await userEvent.type(input, '!');
    expect(node('jev1').data.label).toBe('Classify!');
    await userEvent.clear(input);
    expect('label' in node('jev1').data).toBe(false);
  });

  it('updates join', async () => {
    renderHeader('llm1');
    await userEvent.selectOptions(screen.getByLabelText('Join'), 'all');
    expect(node('llm1').data.join).toBe('all');
  });

  it('has no join for an input node', () => {
    renderHeader('input1');
    expect(screen.queryByLabelText('Join')).not.toBeInTheDocument();
  });

  it('shows the type badge', () => {
    renderHeader('jev1');
    expect(screen.getByText('JEV')).toBeInTheDocument();
  });
});

describe('NodeHeader id commit edge cases', () => {
  it('does nothing when the id is committed unchanged', async () => {
    renderHeader('out_low');
    const before = workflowStore.getState().nodes;
    const input = screen.getByLabelText('Id');
    await userEvent.type(input, 'x');
    await userEvent.type(input, '{Backspace}{Enter}');
    expect(workflowStore.getState().nodes).toBe(before);
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('shows no message when the node vanished before the rename', async () => {
    renderHeader('out_low');
    workflowStore.setState({ renameNode: () => ({ ok: false, reason: 'not-found' }) });
    const input = screen.getByLabelText('Id');
    await userEvent.type(input, 'x{Enter}');
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});
