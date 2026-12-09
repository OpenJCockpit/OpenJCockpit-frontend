# Demo videos from E2E tests

The demo profile records selected, existing E2E tests as paced, narrated product demonstrations, for
tutorials and release videos. There are no separate demo tests: a regular spec gets a `@demo` tag and a
few narration calls, and stays a normal test in every regular run.

Uploading or publishing videos is out of scope; this produces local files only.

## Quick start

From `e2e/`, with the same stack a regular run needs (see [README.md](README.md)):

```bash
npm run e2e:demo                     # record every @demo test
npm run e2e:demo -- locale-switch    # record one demonstration (any Playwright file/title filter)
npm run e2e:demo:process             # convert passing recordings to MP4 (needs FFmpeg)
```

From the repository root, add `-w e2e`, for example `npm run e2e:demo -w e2e -- locale-switch`.

| What                       | Where                                           |
| -------------------------- | ----------------------------------------------- |
| Raw recordings (WebM, VP9) | `e2e/demo-results/<test>/video.webm`            |
| Run report (JSON)          | `e2e/demo-results/report.json`                  |
| Publication-ready MP4      | `e2e/demo-videos/<file>--<test>[-<speed>x].mp4` |

Both directories are gitignored. `demo-results/` is wiped at the start of each demo run;
`demo-videos/` is never touched by Playwright.

## How it works

`playwright.demo.config.ts` reuses `playwright.config.ts` (global setup, readiness checks, web servers,
base URL, sign-in) and changes only what a video needs:

| Setting            | Value                                                                       |
| ------------------ | --------------------------------------------------------------------------- |
| Project            | `demo` (Desktop Chrome, headless), plus the regular `setup` sign-in         |
| Test selection     | `grep: /@demo\b/` on the `demo` project                                     |
| Viewport and video | 1920 × 1080, 30 fps, `video: 'on'`                                          |
| Slow motion        | 1500 ms per browser action                                                  |
| Action decorations | animated cursor, red translucent click point, blue element outline, 1000 ms |
| Workers / retries  | 1 / 0                                                                       |
| Timeout            | 180 s per test                                                              |
| Output             | `demo-results/`                                                             |

The `setup` project signs in **before** recording starts and has video off, so the login form and
credentials never appear in a video.

Playwright's native action title (e.g. `Click getByTestId('nav-settings')`) is configured bottom-right
but hidden with `display: none`, because it shows test locators. `demo.step()` captions describe the
actions in plain English instead. Delete `display: none;` in the config to bring the native title back.

### Isolation from regular runs

Demo behaviour is switched on by the `demoMode` fixture option, which only the `demo` project sets. The
`@demo` tag only _selects_ tests for the demo config; it switches nothing on.

In a regular run (`npm test`, `npm run e2e:full`, …):

- `demo.chapter()`, `demo.explain()` and `demo.pause()` return immediately;
- `demo.step()` runs its action once inside a plain `test.step()`, with the same return value and errors;
- nothing is injected into the page and no video settings change.

## Adapting an existing test

1. Import `test` and `expect` from `support/demo.ts` instead of `@playwright/test`.
2. Add `{ tag: '@demo' }` to the test (keep existing tags: `tag: ['@smoke', '@demo']`).
3. Take the `demo` fixture and add narration around the **existing** interactions and assertions.

Before:

```ts
import { expect, test } from '@playwright/test';

test('switches to Dutch and remembers the choice', async ({ page }) => {
  await enterDashboard(page);
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('locale-select').click();
  await page.getByRole('option', { name: 'Nederlands' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
});
```

After:

```ts
import { expect, test } from '../support/demo.js';

test('switches to Dutch and remembers the choice', { tag: '@demo' }, async ({ page, demo }) => {
  await demo.step('Open OpenJCockpit', () => enterDashboard(page));
  await demo.chapter(
    'Changing the application language',
    'Learn how to switch between the available interface languages.',
  );
  await demo.step('Open the settings page', () => page.getByTestId('nav-settings').click());
  await demo.step('Open the language selector', () => page.getByTestId('locale-select').click(), {
    pauseAfterMs: 1_500, // let viewers read the options
  });
  await demo.step('Select Nederlands (Dutch)', () =>
    page.getByRole('option', { name: 'Nederlands' }).click(),
  );
  await expect(page.locator('html')).toHaveAttribute('lang', 'nl');
  await demo.explain('The interface switches to Dutch right away, without reloading the page.');
  await demo.pause();
});
```

`specs/locale-switch.spec.ts` is the complete working example.

A spec that already imports from `support/fixtures.ts` can combine both fixtures:

```ts
import { mergeTests } from '@playwright/test';
import { test as fixturesTest, expect } from '../support/fixtures.js';
import { test as demoTest } from '../support/demo.js';

const test = mergeTests(fixturesTest, demoTest);
```

## Helper API (`support/demo.ts`)

| Method                                   | Demo mode                                                                                                                                                                | Default |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| `demo.chapter(title, description?, ms?)` | Full-screen chapter card (`page.screencast.showChapter`), blocks until it is gone                                                                                        | 3000 ms |
| `demo.step(title, action, options?)`     | Runs `action` once as `test.step(title)` with a caption shown meanwhile; `options.caption` overrides the caption text, `options.pauseAfterMs` holds the result on screen | —       |
| `demo.explain(message, ms?)`             | Caption describing what the viewer sees, blocks for `ms`                                                                                                                 | 3000 ms |
| `demo.pause(ms?)`                        | Holds the current frame                                                                                                                                                  | 2000 ms |
| `demo.enabled`                           | `true` only in the demo profile                                                                                                                                          | —       |

Captions use `page.screencast.showOverlay`: they are `pointer-events: none` and live outside the
application DOM, so they never affect clicks, locators or assertions.

Writing guidelines:

- Write in English, for an end user learning the product: "Open the language selector", not "Click
  locale-select". The narration stays English even when the demo switches the UI language.
- Use chapters for sections of the workflow, not for every click.
- Only explain what the test actually demonstrates and asserts.
- Pauses are for storytelling only. Synchronise with assertions (`expect(...)`), never with `pause()`.

## Converting to MP4

`npm run e2e:demo:process` reads `demo-results/report.json` and converts the recordings of **passing**
`@demo` tests to H.264 MP4 (`yuv420p`, 30 fps, fast start, original 1920 × 1080, no audio). Recordings
of failed tests are skipped. The raw WebM files are never modified.

```bash
npm run e2e:demo:process                     # 1.0x, the default (recording is already slowed down)
npm run e2e:demo:process -- --speed=0.75     # 75 % speed, written as …-0.75x.mp4
npm run e2e:demo:process -- --overwrite      # replace an existing MP4
DEMO_SPEED=0.75 npm run e2e:demo:process     # same as --speed
```

An existing MP4 is never overwritten without `--overwrite`.

**Prerequisite: FFmpeg** on `PATH` (`brew install ffmpeg`, `sudo apt-get install ffmpeg`, or
`winget install Gyan.FFmpeg`). Recording itself does not need it; without it the script stops with
install instructions. Playwright's bundled FFmpeg cannot be used: it has no H.264 encoder.

## Adjusting the recording

All recording settings live in the `demo` project of `playwright.demo.config.ts`: `launchOptions.slowMo`
for overall pace, `video.show.actions` for the cursor, click point, highlight and timing, and `video.size`
with `viewport` for resolution (keep the two equal). Per-test pacing belongs in the spec, through
`pauseAfterMs`, `demo.pause()` and the chapter and caption durations.

## Before publishing a video

Watch the whole recording. Recordings show the local `e2e` test identity and seeded demo data only, but
any credential, token, personal data or internal detail that appears on screen blocks publication. The
general warning in [README.md](README.md) about traces and storage state still applies to everything in
`demo-results/`: don't share that directory, only the reviewed MP4.
