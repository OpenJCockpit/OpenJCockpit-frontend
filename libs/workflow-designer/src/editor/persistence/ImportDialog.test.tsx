import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ImportOutcome } from '../../persistence';
import ImportDialog from './ImportDialog';

const failed = (error: object): ImportOutcome =>
  ({ ok: false, source: 'parse', error }) as unknown as ImportOutcome;

describe('ImportDialog', () => {
  it('confirms a successful import, with a note when automatic layout failed', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ImportDialog outcome={{ ok: true, noLayout: false }} onClose={onClose} />,
    );
    expect(screen.getByRole('dialog', { name: 'Imported' })).toBeInTheDocument();
    expect(screen.queryByText(/couldn't be arranged/)).toBeNull();
    rerender(
      <ImportDialog outcome={{ ok: true, noLayout: true }} layoutFailed onClose={onClose} />,
    );
    expect(screen.getByText(/couldn't be arranged/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Close' })[1]!);
    expect(onClose).toHaveBeenCalled();
  });

  it('explains a newer schema version and a JSON syntax error', () => {
    const { rerender } = render(
      <ImportDialog
        outcome={failed({ kind: 'newer-version', message: 'newer', version: 99 })}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/version 99 is newer/);
    rerender(
      <ImportDialog
        outcome={failed({ kind: 'json', message: 'Not valid JSON: x', detail: 'Unexpected token' })}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Not valid JSON: Unexpected token');
  });

  it('lists up to ten schema issues and counts the rest', () => {
    const issues = Array.from({ length: 12 }, (_, i) => ({
      path: `nodes.${i}`,
      message: `bad ${i}`,
    }));
    render(
      <ImportDialog
        outcome={failed({ kind: 'invalid', message: 'invalid', issues })}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('nodes.9')).toBeInTheDocument();
    expect(screen.queryByText('nodes.10')).toBeNull();
    expect(screen.getByText('and 2 more')).toBeInTheDocument();
  });

  it('shows no list for a short issue list', () => {
    render(
      <ImportDialog
        outcome={failed({
          kind: 'invalid',
          message: 'invalid',
          issues: [{ path: 'name', message: 'required' }],
        })}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByText(/more$/)).toBeNull();
    expect(screen.getByText('name')).toBeInTheDocument();
  });
});
