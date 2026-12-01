import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ApprovalForm } from './ApprovalForm';

const base = { prompt: 'Approve?' };
const setup = (c: Record<string, unknown> = base) => {
  const onChange = vi.fn();
  render(<ApprovalForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('ApprovalForm', () => {
  it('edits the prompt', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Approve refund?' } });
    expect(onChange).toHaveBeenCalledWith({ prompt: 'Approve refund?' });
  });

  it('emits assignedTo undefined when emptied', async () => {
    const onChange = setup({ ...base, assignedTo: 'team' });
    await userEvent.clear(screen.getByLabelText('Assigned to'));
    expect(onChange).toHaveBeenLastCalledWith({ assignedTo: undefined });
  });

  it('edits the timeout and on-timeout behavior', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Timeout (ms)'), { target: { value: '1000' } });
    expect(onChange).toHaveBeenCalledWith({ timeoutMs: 1000 });
    fireEvent.change(screen.getByLabelText('On timeout'), { target: { value: 'proceed' } });
    expect(onChange).toHaveBeenCalledWith({ timeoutBehavior: 'proceed' });
  });

  it('sets assignedTo when typed', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Assigned to'), { target: { value: 'ops' } });
    expect(onChange).toHaveBeenCalledWith({ assignedTo: 'ops' });
  });

  it('emits timeoutBehavior undefined when cleared', () => {
    const onChange = setup({ ...base, timeoutBehavior: 'reject' });
    fireEvent.change(screen.getByLabelText('On timeout'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith({ timeoutBehavior: undefined });
  });
});
