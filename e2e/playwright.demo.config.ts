/**
 * Demo profile: records selected E2E tests as product demonstration videos (see DEMO-VIDEOS.md). Run with `npm run e2e:demo`.
 *
 * Everything not overridden here — global setup, readiness checks, the reduced-mode web servers, base
 * URLs, authentication — comes from `playwright.config.ts`, which stays the single source of truth and
 * is not changed by this file.
 *
 * Only tests tagged `@demo` run. Demo behaviour itself (narration overlays and pacing from
 * `support/demo.ts`) is switched on by the `demoMode` option of the `demo` project, never by the tag.
 */

import { defineConfig } from '@playwright/test';
import baseConfig from './playwright.config.js';
import type { DemoOptions } from './support/demo.js';

const RESOLUTION = { width: 1920, height: 1080 };

function baseProject(name: string) {
  const project = baseConfig.projects?.find((candidate) => candidate.name === name);
  if (!project) throw new Error(`playwright.config.ts no longer defines a "${name}" project.`);
  return project;
}

const setupProject = baseProject('setup');
const dashboardProject = baseProject('dashboard');

export default defineConfig<DemoOptions>({
  ...baseConfig,
  // Separate from test-results/ so a demo run never touches regular results. Raw videos land here.
  outputDir: './demo-results',
  workers: 1,
  retries: 0,
  timeout: 180_000,
  // The JSON report tells `npm run e2e:demo:process` which recordings came from passing tests.
  reporter: [['list'], ['json', { outputFile: 'demo-results/report.json' }]],
  use: {
    ...baseConfig.use,
    headless: true,
    trace: 'off',
    screenshot: 'off',
  },
  projects: [
    // Signs in before any recording starts, so the login form never appears in a video.
    { ...setupProject, use: { ...setupProject.use, video: 'off' } },
    {
      // Same browser, base URL, locale and stored session as the regular `dashboard` project.
      ...dashboardProject,
      name: 'demo',
      grep: /@demo\b/,
      use: {
        ...dashboardProject.use,
        headless: true,
        demoMode: true,
        viewport: RESOLUTION,
        launchOptions: { slowMo: 1_500 },
        video: {
          mode: 'on',
          size: RESOLUTION,
          fps: 30,
          show: {
            actions: {
              cursor: 'pointer',
              duration: 1_000,
              position: 'bottom-right',
              style: {
                point:
                  'width: 30px; height: 30px; border-radius: 50%; background: rgba(255, 0, 0, 0.3);',
                highlight: 'outline: 2px solid #2563eb; background: rgba(37, 99, 235, 0.1);',
                // The native title names the API call and locator (e.g. "Click getByTestId('nav-settings')"),
                // which is test jargon, so it is hidden; `demo.step()` captions narrate actions instead.
                // Delete `display: none;` to show it again at the configured position.
                title: 'font-size: 18px; display: none;',
              },
            },
          },
        },
      },
    },
  ],
});
