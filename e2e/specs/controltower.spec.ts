/**
 * ControlTower — interview-first discovery on the reduced stack.
 *
 * `npm run stack:reduced` starts ai-control-service with CONTROLTOWER_ASSISTANT_MODE=demo: a deterministic
 * assistant without an LLM (answers shorter than 25 characters get one follow-up, every generation returns the
 * same three specs, titled after the first answer to the `goal` question). That makes the interview flow
 * repeatable here. Each run tags its answers, so earlier runs' interviews and drafts on the shared seeded
 * project never satisfy an assertion.
 *
 * Not covered: approval that succeeds and dispatch. Both need a policy decision from embabel-agent-service and
 * approval pushes to the project's git remote; the reduced stack has neither. The second test proves the
 * fail-closed half instead. Full mode runs the embabel assistant (asynchronous, LLM-backed), so this spec skips
 * there.
 */

import { test, expect } from '../support/fixtures.js';
import type { APIRequestContext, Page } from '@playwright/test';
import { env } from '../support/env.js';
import { enterDashboard, selectProject } from '../support/enterDashboard.js';
import { requestAccessToken } from '../support/keycloak.js';
import { SEEDED_PROJECT_ID, SEEDED_PROJECT_NAME } from '../support/seedData.js';
import { testIds } from '../support/testIds.js';

// Built-in "Project discovery" template (ai-control-service BuiltInDiscoveryTemplates).
const PROJECT_TEMPLATE = 'Project discovery';
const QUESTIONS = [
  'What is the measurable project outcome and who benefits?',
  'What is included and explicitly out of scope?',
  'Which architecture, integrations, technologies and constraints apply?',
  'Which ISO 25010, security and acceptance requirements are important?',
];
// DemoDiscoveryAssistant.FOLLOW_UP
const DEMO_FOLLOW_UP =
  'Can you make this more concrete with an example, a measurable result and the boundaries of the scope?';
const ADEQUATE_ANSWERS = [
  'Dispatchers see every delayed shipment within five minutes of the delay.',
  'Included: delay alerts on the dashboard. Excluded: customer notifications.',
  'A Spring Boot service reading the existing PostgreSQL shipment tables.',
  'Alerts are covered by tests and the service keeps an audit log of alerts.',
];
const DEMO_MODE_HINT =
  'ai-control-service must run with CONTROLTOWER_ASSISTANT_MODE=demo: start the stack with `npm run stack:reduced`';

/** Unique per run; under 25 characters, so the demo assistant judges it inadequate. */
function runTag(): string {
  return `e2e ${Date.now().toString(36)}`;
}

/** The three titles DemoDiscoveryAssistant.decompose gives for this first `goal` answer. */
function demoSpecTitles(goal: string): string[] {
  return [
    `Define acceptance contract for ${goal}`,
    `Implement minimum increment for ${goal}`,
    `Verify quality for ${goal}`,
  ];
}

async function openInterviews(page: Page): Promise<void> {
  await enterDashboard(page);
  await selectProject(page, SEEDED_PROJECT_NAME);
  await page.getByTestId(testIds.navAppControltower).click();
  await page.getByRole('link', { name: 'Discovery interviews' }).click();
}

async function answer(page: Page, text: string): Promise<void> {
  await page.getByLabel('Your answer').fill(text);
  await page.getByRole('button', { name: 'Submit answer' }).click();
}

const api = (path: string) => `${env.apiBaseUrl}/api${path}`;
const discovery = (path: string) => api(`/projects/${SEEDED_PROJECT_ID}/discovery${path}`);

interface Interview {
  id: string;
  status: string;
  currentQuestion?: string;
}

interface Spec {
  id: string;
  title: string;
  status: string;
  interviewId?: string;
}

async function bearer(): Promise<Record<string, string>> {
  const token = await requestAccessToken(env.username, env.password);
  expect(token.ok).toBe(true);
  // The token is only ever used as a bearer header value and never logged.
  return { Authorization: `Bearer ${token.accessToken}` };
}

async function projectTemplateId(
  request: APIRequestContext,
  headers: Record<string, string>,
): Promise<string> {
  const response = await request.get(api('/discovery-templates'), { headers });
  expect(response.status()).toBe(200);
  const templates = (await response.json()) as { id: string; name: string; kind: string }[];
  const template = templates.find((t) => t.name === PROJECT_TEMPLATE && t.kind === 'PROJECT');
  expect(template, `built-in "${PROJECT_TEMPLATE}" template`).toBeDefined();
  return (template as { id: string }).id;
}

test.describe('ControlTower discovery (demo assistant, reduced stack)', () => {
  test.skip(
    env.mode !== 'reduced',
    'Full mode runs the embabel assistant (LLM, asynchronous); this spec needs the deterministic demo assistant',
  );

  test('a project interview asks a follow-up, completes and generates three draft specs', async ({
    page,
  }) => {
    const goal = runTag();
    const titles = demoSpecTitles(goal);

    await openInterviews(page);
    // SelectField is a custom combobox (button + listbox), not a native <select>.
    await page.getByRole('combobox', { name: 'Interview template' }).click();
    await page.getByRole('option', { name: `${PROJECT_TEMPLATE} (Initial project)` }).click();
    await page.getByRole('button', { name: 'Start interview' }).click();

    await expect(page).toHaveURL(/\/controltower\/interviews\/[^/?]+$/);
    await expect(page.getByRole('heading', { name: QUESTIONS[0] })).toBeVisible();
    await expect(page.getByText('Question 1 of 4')).toBeVisible();

    // Too short for the demo assistant: the same question gets one follow-up.
    await answer(page, goal);
    await expect(page.getByRole('heading', { name: DEMO_FOLLOW_UP }), DEMO_MODE_HINT).toBeVisible();
    await expect(page.getByText(/Question 1 of 4.*Follow-up 1 of up to 2/)).toBeVisible();

    await answer(page, ADEQUATE_ANSWERS[0]);
    for (let index = 1; index < QUESTIONS.length; index += 1) {
      await expect(page.getByRole('heading', { name: QUESTIONS[index] })).toBeVisible();
      await answer(page, ADEQUATE_ANSWERS[index]);
    }

    await expect(page.getByRole('heading', { name: 'Interview completed' })).toBeVisible();
    const transcript = page.getByRole('region', { name: 'Questions and answers' });
    await expect(transcript.getByRole('definition')).toHaveCount(QUESTIONS.length + 1);
    await expect(transcript).toContainText(goal);

    await page.getByRole('button', { name: 'Generate spec drafts' }).click();

    await expect(page).toHaveURL(/\/controltower\/specs\?interview=/);
    await expect(page.getByRole('status').filter({ hasText: '3 drafts created.' })).toBeVisible();
    for (const title of titles) {
      const row = page.getByRole('button', { name: new RegExp(`^${title}`) });
      await expect(row).toBeVisible();
      await expect(row).toContainText('Draft');
      await expect(row).toContainText('not on a branch yet');
    }
  });

  test('approval fails closed when no policy decision can be obtained', async ({ request }) => {
    const headers = await bearer();
    const templateId = await projectTemplateId(request, headers);

    const started = await request.post(discovery('/interviews'), { headers, data: { templateId } });
    expect(started.status()).toBe(201);
    let interview = (await started.json()) as Interview;

    // Adequate answers only: four questions, no follow-ups.
    for (const text of ADEQUATE_ANSWERS) {
      const answered = await request.post(discovery(`/interviews/${interview.id}/answers`), {
        headers,
        data: { answer: text },
      });
      expect(answered.status()).toBe(200);
      interview = (await answered.json()) as Interview;
      expect(interview.status, DEMO_MODE_HINT).not.toBe('ASSESSING');
    }
    expect(interview.status).toBe('COMPLETE');

    const generated = await request.post(discovery(`/interviews/${interview.id}/generate`), {
      headers,
      data: {},
    });
    expect(generated.status()).toBe(200);
    expect(((await generated.json()) as Interview).status).toBe('GENERATED');

    const listed = await request.get(discovery('/specs'), { headers });
    const drafts = ((await listed.json()) as Spec[]).filter((s) => s.interviewId === interview.id);
    expect(drafts.map((s) => s.status)).toEqual(['DRAFT', 'DRAFT', 'DRAFT']);
    const draft = drafts[0] as Spec;

    // The reduced stack has no embabel-agent-service, so the policy decision point is unreachable.
    const approve = await request.post(discovery(`/specs/${draft.id}/approve`), { headers });
    expect(approve.status()).toBe(502);
    expect(((await approve.json()) as { code: string }).code).toBe('EMBABEL_UNAVAILABLE');

    const after = await request.get(discovery('/specs'), { headers });
    const unchanged = ((await after.json()) as Spec[]).find((s) => s.id === draft.id);
    expect(unchanged?.status).toBe('DRAFT');
  });
});
