import type { Locator, Page } from '@playwright/test';

/**
 * The projects page lists projects in a table, one row each, with a "Select"
 * button per row. It has no per-project test id, so rows are found by role and
 * text. Pass a project name to pick that project's button, or nothing for the
 * first one.
 */
export function projectSelectButton(page: Page, name?: string): Locator {
  const scope = name ? page.getByRole('row').filter({ hasText: name }) : page;
  return scope.getByRole('button', { name: 'Select', exact: true }).first();
}
