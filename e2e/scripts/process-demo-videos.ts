/**
 * Converts the raw WebM recordings of the last `npm run e2e:demo` run into YouTube-ready MP4 files
 * (H.264, yuv420p, 30 fps, fast start, original resolution, no audio).
 *
 *   npm run e2e:demo:process                      # 1.0x playback speed
 *   npm run e2e:demo:process -- --speed=0.75      # slower playback
 *   npm run e2e:demo:process -- --overwrite       # replace existing MP4 files
 *
 * Only recordings of tests that passed are converted; the list comes from demo-results/report.json.
 * Raw recordings are never modified. Output goes to demo-videos/, which Playwright never cleans.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPORT_PATH = join(E2E_DIR, 'demo-results', 'report.json');
const OUTPUT_DIR = join(E2E_DIR, 'demo-videos');
const OUTPUT_FPS = 30;

interface ReportAttachment {
  name: string;
  path?: string;
  contentType: string;
}
interface ReportResult {
  status: string;
  attachments: ReportAttachment[];
}
interface ReportTest {
  projectName: string;
  results: ReportResult[];
}
interface ReportSpec {
  title: string;
  file: string;
  tests: ReportTest[];
}
interface ReportSuite {
  specs?: ReportSpec[];
  suites?: ReportSuite[];
}

interface Recording {
  name: string;
  status: string;
  videos: string[];
}

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function parseArgs(argv: string[]): { speed: number; overwrite: boolean } {
  let speed = Number(process.env.DEMO_SPEED ?? '1');
  let overwrite = false;
  for (const arg of argv) {
    if (arg.startsWith('--speed=')) speed = Number(arg.slice('--speed='.length));
    else if (arg === '--overwrite') overwrite = true;
    else fail(`Unknown argument "${arg}". Supported: --speed=<factor>, --overwrite.`);
  }
  if (!Number.isFinite(speed) || speed <= 0 || speed > 4) {
    fail('The playback speed must be a number greater than 0 and at most 4, for example 0.75.');
  }
  return { speed, overwrite };
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/\.spec\.ts$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function collectRecordings(suite: ReportSuite, into: Recording[] = []): Recording[] {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests) {
      if (test.projectName !== 'demo') continue;
      const result = test.results.at(-1);
      if (!result) continue;
      into.push({
        name: `${slug(spec.file.split('/').at(-1) ?? spec.file)}--${slug(spec.title)}`,
        status: result.status,
        videos: result.attachments
          .filter((a) => a.name === 'video' && a.contentType === 'video/webm' && a.path)
          .map((a) => a.path as string),
      });
    }
  }
  for (const child of suite.suites ?? []) collectRecordings(child, into);
  return into;
}

function ensureFfmpeg(): void {
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-version'], { stdio: 'ignore' });
  if (probe.error || probe.status !== 0) {
    fail(
      'FFmpeg was not found on PATH. The raw WebM recordings in demo-results/ are unaffected.\n' +
        '  Install FFmpeg, then run this command again:\n' +
        '    macOS:          brew install ffmpeg\n' +
        '    Debian/Ubuntu:  sudo apt-get install ffmpeg\n' +
        '    Windows:        winget install Gyan.FFmpeg',
    );
  }
}

function convert(input: string, output: string, speed: number): boolean {
  const filters = speed === 1 ? [] : ['-vf', `setpts=${(1 / speed).toFixed(9)}*PTS`];
  const result = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      ...filters,
      '-r',
      String(OUTPUT_FPS),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      output,
    ],
    { stdio: 'inherit' },
  );
  return result.status === 0;
}

function main(): void {
  const { speed, overwrite } = parseArgs(process.argv.slice(2));
  if (!existsSync(REPORT_PATH)) {
    fail(`No demo report at ${REPORT_PATH}. Record the videos first with: npm run e2e:demo`);
  }
  const report = JSON.parse(readFileSync(REPORT_PATH, 'utf8')) as ReportSuite;
  const recordings = collectRecordings(report);
  if (recordings.length === 0) fail('The last demo run recorded no @demo tests.');

  ensureFfmpeg();
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const suffix = speed === 1 ? '' : `-${speed}x`;
  let converted = 0;
  let failures = 0;
  for (const recording of recordings) {
    if (recording.status !== 'passed') {
      console.warn(
        `⚠ Skipping "${recording.name}": the test ${recording.status}. Not publishable.`,
      );
      continue;
    }
    recording.videos.forEach((input, index) => {
      const output = join(
        OUTPUT_DIR,
        `${recording.name}${index > 0 ? `-${index + 1}` : ''}${suffix}.mp4`,
      );
      if (!existsSync(input)) {
        console.warn(`⚠ Skipping missing recording ${input}`);
        return;
      }
      if (existsSync(output) && !overwrite) {
        console.warn(`⚠ ${output} already exists. Pass --overwrite to replace it.`);
        return;
      }
      console.log(`▶ ${input}\n  → ${output} (${speed}x)`);
      if (convert(input, output, speed)) converted += 1;
      else failures += 1;
    });
  }
  console.log(`\nConverted ${converted} video(s) into ${OUTPUT_DIR}.`);
  if (failures > 0) fail(`${failures} conversion(s) failed; see the FFmpeg output above.`);
}

main();
