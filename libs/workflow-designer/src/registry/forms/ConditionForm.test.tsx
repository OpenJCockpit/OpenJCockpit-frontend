import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { ConditionForm } from './ConditionForm';

const config = {
  branches: [
    { id: 'branch1', when: 'a == b' },
    { id: 'else', else: true },
  ],
};
const setup = (issues: ValidationIssue[] = []) => {
  const onChange = vi.fn();
  render(
    <ConditionForm
      nodeId="n"
      config={structuredClone(config)}
      issues={issues}
      onChange={onChange}
    />,
  );
  return onChange;
};

describe('ConditionForm', () => {
  it('adds a branch before the else branch', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Add branch' }));
    expect(onChange).toHaveBeenCalledWith({
      branches: [
        { id: 'branch1', when: 'a == b' },
        { id: 'branch2', when: '' },
        { id: 'else', else: true },
      ],
    });
  });

  it('hides when for an else branch', () => {
    setup();
    expect(screen.getAllByLabelText('When')).toHaveLength(1);
  });

  it('toggling else swaps when for else: true, and back', async () => {
    const onChange = setup();
    await userEvent.click(screen.getAllByLabelText('Else (no condition)')[0]!);
    expect(onChange).toHaveBeenLastCalledWith({
      branches: [
        { id: 'branch1', else: true },
        { id: 'else', else: true },
      ],
    });
    await userEvent.click(screen.getAllByLabelText('Else (no condition)')[1]!);
    expect(onChange).toHaveBeenLastCalledWith({
      branches: [
        { id: 'branch1', when: 'a == b' },
        { id: 'else', when: '' },
      ],
    });
  });

  it('shows an issue on the row it belongs to', () => {
    const issue: ValidationIssue = {
      level: 'error',
      code: 'x',
      message: 'Bad id',
      path: 'branches[1].id',
    };
    setup([issue]);
    const rows = screen.getAllByRole('group', { name: /^Branch \d/ });
    expect(within(rows[1]!).getByText('Bad id')).toBeInTheDocument();
    expect(within(rows[0]!).queryByText('Bad id')).not.toBeInTheDocument();
  });

  it('shows the operator hint under when', () => {
    setup();
    expect(screen.getByText(/Operators: == != > >= < <= contains/)).toBeInTheDocument();
  });

  it('edits the branch id and the when expression', () => {
    const onChange = setup();
    fireEvent.change(screen.getAllByLabelText('Id')[0]!, { target: { value: 'big' } });
    expect(onChange).toHaveBeenLastCalledWith({
      branches: [
        { id: 'big', when: 'a == b' },
        { id: 'else', else: true },
      ],
    });
    fireEvent.change(screen.getByLabelText('When'), { target: { value: 'a > 1' } });
    expect(onChange).toHaveBeenLastCalledWith({
      branches: [
        { id: 'branch1', when: 'a > 1' },
        { id: 'else', else: true },
      ],
    });
  });

  it('appends a branch when there is no else branch', async () => {
    const onChange = vi.fn();
    render(
      <ConditionForm
        nodeId="n"
        config={{ branches: [{ id: 'branch1', when: 'a == b' }] }}
        issues={[]}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add branch' }));
    expect(onChange).toHaveBeenCalledWith({
      branches: [
        { id: 'branch1', when: 'a == b' },
        { id: 'branch2', when: '' },
      ],
    });
  });

  it('shows an empty when for a branch that has none', () => {
    const onChange = vi.fn();
    render(
      <ConditionForm
        nodeId="n"
        config={{ branches: [{ id: 'branch1' }] }}
        issues={[]}
        onChange={onChange}
      />,
    );
    expect(screen.getByLabelText('When')).toHaveValue('');
  });
});
