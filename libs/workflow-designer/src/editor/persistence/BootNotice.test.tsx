import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithPersistence } from './persistenceTestUtils';
import BootNotice from './BootNotice';
import { useUiStore } from '../uiStore';

describe('BootNotice', () => {
  it('shows the name and message, and Dismiss hides it', async () => {
    const user = userEvent.setup();
    const { autosave } = renderWithPersistence(<BootNotice />);
    act(() =>
      useUiStore.getState().setBootNotice({ id: 'x', name: 'My flow', error: { kind: 'corrupt', message: 'bad data' } })
    );
    expect(screen.getByRole('alert')).toHaveTextContent('My flow');
    expect(screen.getByRole('alert')).toHaveTextContent('bad data');
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    autosave.stop();
  });
});
