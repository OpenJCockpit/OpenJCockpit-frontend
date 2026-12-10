/**
 * Demo mode: narration and pacing for product demonstration videos recorded from existing E2E tests.
 *
 * A spec opts in by importing `test`/`expect` from this module and using the `demo` fixture:
 *
 *   test('…', { tag: '@demo' }, async ({ page, demo }) => {
 *     await demo.chapter('Changing the application language', 'Learn how to switch languages.');
 *     await demo.step('Open the language selector', () => page.getByTestId('locale-select').click());
 *     await demo.explain('The interface is now displayed in Dutch.');
 *     await demo.pause();
 *   });
 *
 * Isolation: every narration and pacing method is a no-op unless the `demoMode` option is `true`. Only
 * `playwright.demo.config.ts` sets it; the `@demo` tag merely selects tests for that config and never
 * switches demo behaviour on by itself. With demo mode off, `demo.step()` runs its action inside a plain
 * `test.step()` and nothing is injected into the page and no time is added.
 *
 * All overlays use Playwright's native screencast API (`page.screencast.showChapter` / `showOverlay`),
 * which renders them `pointer-events: none` outside the page's DOM, so they never intercept clicks or
 * affect locators and assertions.
 *
 * Specs that already import from `support/fixtures.ts` can combine both with
 * `mergeTests(fixturesTest, demoTest)`.
 */

import { test as base, expect, type Page } from '@playwright/test';

const DEMO_DEFAULTS = {
  chapterDurationMs: 3_000,
  explainDurationMs: 3_000,
  pauseDurationMs: 2_000,
} as const;

interface DemoStepOptions {
  /** Viewer-facing caption shown while the step runs. Defaults to the step title. */
  caption?: string;
  /** Extra time, in demo mode only, to let the viewer take in the result after the action. */
  pauseAfterMs?: number;
}

export interface Demo {
  /** `true` only when running under the dedicated demo configuration. */
  readonly enabled: boolean;
  /** Full-screen chapter card introducing a section of the workflow. Blocks for `durationMs`. */
  chapter(title: string, description?: string, durationMs?: number): Promise<void>;
  /** Runs `action` exactly once as a `test.step`, captioned in demo mode. Returns its result. */
  step<T>(title: string, action: () => Promise<T>, options?: DemoStepOptions): Promise<T>;
  /** Caption explaining what the viewer is looking at. Blocks for `durationMs`. */
  explain(message: string, durationMs?: number): Promise<void>;
  /** Storytelling pause. Never a substitute for an assertion or proper synchronisation. */
  pause(durationMs?: number): Promise<void>;
}

export interface DemoOptions {
  demoMode: boolean;
}

interface DemoFixtures {
  demo: Demo;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Lower-third caption, centred at the bottom where application pages rarely place content. The width
// cap keeps it clear of the sidebar and of the bottom-right corner where Playwright's native action
// title would appear if it is re-enabled in playwright.demo.config.ts.
const CAPTION_KINDS = {
  step: { label: 'Step', accent: '#2563eb', labelColor: '#93c5fd' },
  explain: { label: 'Note', accent: '#16a34a', labelColor: '#86efac' },
} as const;

function captionHtml(text: string, kind: keyof typeof CAPTION_KINDS): string {
  const { label, accent, labelColor } = CAPTION_KINDS[kind];
  return `
    <div style="position: absolute; left: 50%; bottom: 56px; transform: translateX(-50%); max-width: 56%;
      padding: 16px 24px; border-left: 6px solid ${accent}; border-radius: 10px;
      background: rgba(15, 23, 42, 0.88); color: #fff; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; line-height: 1.35;">
      <div style="font-size: 14px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
        color: ${labelColor}; margin-bottom: 4px;">${label}</div>
      <div style="font-size: 26px; font-weight: 500;">${escapeHtml(text)}</div>
    </div>`;
}

function createDemo(page: Page, enabled: boolean): Demo {
  const step: Demo['step'] = (title, action, options = {}) =>
    base.step(title, async () => {
      if (!enabled) return action();
      const caption = await page.screencast.showOverlay(
        captionHtml(options.caption ?? title, 'step'),
      );
      try {
        const result = await action();
        if (options.pauseAfterMs) await page.waitForTimeout(options.pauseAfterMs);
        return result;
      } finally {
        await caption.dispose();
      }
    });

  return {
    enabled,
    async chapter(title, description, durationMs = DEMO_DEFAULTS.chapterDurationMs) {
      if (!enabled) return;
      await page.screencast.showChapter(title, { description, duration: durationMs });
    },
    step,
    async explain(message, durationMs = DEMO_DEFAULTS.explainDurationMs) {
      if (!enabled) return;
      const caption = await page.screencast.showOverlay(captionHtml(message, 'explain'));
      try {
        await page.waitForTimeout(durationMs);
      } finally {
        await caption.dispose();
      }
    },
    async pause(durationMs = DEMO_DEFAULTS.pauseDurationMs) {
      if (!enabled) return;
      await page.waitForTimeout(durationMs);
    },
  };
}

export const test = base.extend<DemoFixtures & DemoOptions>({
  demoMode: [false, { option: true }],
  demo: async ({ page, demoMode }, use) => {
    await use(createDemo(page, demoMode));
  },
});

export { expect };
