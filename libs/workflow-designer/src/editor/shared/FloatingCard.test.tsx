import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithStore } from './../editorTestUtils';
import FloatingCard from './FloatingCard';

const renderCard = (side: 'left' | 'right' = 'left') =>
  renderWithStore(
    <FloatingCard className="extra" label="Node palette" side={side}>
      <p>Body</p>
    </FloatingCard>,
  );

describe('FloatingCard', () => {
  it('is labelled and open to begin with', () => {
    renderCard();
    expect(screen.getByRole('complementary', { name: 'Node palette' })).toHaveAttribute(
      'data-collapsed',
      'false',
    );
    expect(screen.getByText('Body')).toBeVisible();
  });

  it('collapses and expands from the toggle button', async () => {
    renderCard('right');
    const toggle = screen.getByRole('button', { name: 'Collapse node palette' });
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Body')).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Expand node palette' }));
    expect(screen.getByText('Body')).toBeVisible();
  });

  it('also toggles when its title is clicked', async () => {
    renderCard();
    await userEvent.click(screen.getByText('Node palette'));
    expect(screen.getByRole('complementary')).toHaveAttribute('data-collapsed', 'true');
    await userEvent.click(screen.getByText('Node palette'));
    expect(screen.getByRole('complementary')).toHaveAttribute('data-collapsed', 'false');
  });
});
