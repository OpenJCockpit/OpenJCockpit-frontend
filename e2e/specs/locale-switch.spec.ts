/**
 * locale-switch.spec.ts
 *
 * Proves the language selector on the settings page: choosing Nederlands translates
 * the UI, updates `<html lang>` and survives a reload (the choice is saved in
 * localStorage). It does not cover every screen; unit tests and the check:i18n
 * key-parity gate cover translation completeness.
 *
 * Tagged `@demo`: `npm run e2e:demo` also records it as a tutorial video. The `demo`
 * narration calls are no-ops in regular runs (see support/demo.ts).
 */

import { expect, test } from '../support/demo.js';
import { enterDashboard } from '../support/enterDashboard.js';

test.describe('language selector', () => {
  test('switches to Dutch and remembers the choice', { tag: '@demo' }, async ({ page, demo }) => {
    await demo.step('Open OpenJCockpit', () => enterDashboard(page));
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await demo.chapter(
      'Changing the application language',
      'Learn how to switch between the available interface languages.',
    );

    await demo.step('Open the settings page', () => page.getByTestId('nav-settings').click(), {
      pauseAfterMs: 1_000,
    });

    await demo.step('Open the language selector', () => page.getByTestId('locale-select').click(), {
      pauseAfterMs: 1_500,
    });
    await demo.step('Select Nederlands (Dutch)', () =>
      page.getByRole('option', { name: 'Nederlands' }).click(),
    );

    await expect(page.getByRole('navigation', { name: 'Hoofdnavigatie' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    await demo.explain('The interface switches to Dutch right away, without reloading the page.');

    await demo.chapter(
      'Your choice is remembered',
      'The selected language stays active after the page is reloaded.',
    );

    await demo.step('Reload the page', () => page.reload());
    await demo.step('Open the settings page again', () => page.getByTestId('nav-settings').click());
    await expect(page.getByRole('navigation', { name: 'Hoofdnavigatie' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
    await demo.explain('After the reload, the interface is still displayed in Dutch.');

    await demo.chapter(
      "You're all set",
      'Change the interface language at any time on the settings page. Your choice is saved in this browser.',
    );
    await demo.pause();
  });
});
