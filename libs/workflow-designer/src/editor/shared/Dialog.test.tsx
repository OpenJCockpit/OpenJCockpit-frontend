import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import Dialog from './Dialog';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Opener</button>
      {open && (
        <Dialog title="Hello" onClose={() => setOpen(false)}>
          <button>First</button>
          <button>Second</button>
        </Dialog>
      )}
    </>
  );
}

describe('Dialog', () => {
  it('is labelled, moves focus in and restores it on close', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByText('Opener');
    await user.click(opener);
    expect(screen.getByRole('dialog', { name: 'Hello' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('wraps Tab in both directions', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText('Opener'));
    await user.tab();
    await user.tab();
    expect(screen.getByText('Second')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText('Second')).toHaveFocus();
  });

  it('closes on backdrop click', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    await user.click(screen.getByText('Opener'));
    await user.click(container.querySelector('.dialog__backdrop')!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
