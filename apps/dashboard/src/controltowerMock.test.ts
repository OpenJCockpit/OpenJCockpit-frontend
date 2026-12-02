import { describe, expect, it } from 'vitest';
import { controltowerRoutes } from '../mock/controltowerRoutes';
import { MockError, type Rec } from '../mock/store';

function call(method: string, path: string, body: Rec = {}) {
  for (const [m, pattern, handler] of controltowerRoutes) {
    const match = m === method ? pattern.exec(`/api${path}`) : null;
    if (match) {
      return handler({
        p: match.slice(1).map(decodeURIComponent),
        query: new URLSearchParams(),
        body,
      }) as never as Rec & Rec[];
    }
  }
  throw new Error(`no route ${method} ${path}`);
}

describe('ControlTower mock routes', () => {
  it('manages templates and protects built-in ones', () => {
    const templates = call('GET', '/discovery-templates');
    expect(templates.length).toBeGreaterThan(0);
    const created = call('POST', '/discovery-templates', {
      name: 'T',
      kind: 'FEATURE',
      questions: [],
    });
    expect(created).toMatchObject({ name: 'T' });
    expect(
      call('PUT', `/discovery-templates/${String(created.id)}`, { name: 'U', questions: [] }),
    ).toMatchObject({ name: 'U', builtIn: false });
    expect(call('DELETE', `/discovery-templates/${String(created.id)}`)).toBeNull();
    const builtIn = { ...(templates[0] as Rec) };
    (templates[0] as Rec).builtIn = true;
    expect(() => call('PUT', `/discovery-templates/${String(builtIn.id)}`, {})).toThrow(MockError);
    expect(() => call('DELETE', `/discovery-templates/${String(builtIn.id)}`)).toThrow(MockError);
    (templates[0] as Rec).builtIn = builtIn.builtIn;
    expect(call('GET', '/discovery-spec-templates')[0]).toMatchObject({ defaultTemplate: true });
    expect(call('POST', '/discovery-spec-templates', { name: 'S', content: 'c' })).toMatchObject({
      defaultTemplate: false,
      builtIn: false,
    });
  });

  it('seeds a project on first use with specs in every status', () => {
    const specs = call('GET', '/projects/seeded/discovery/specs');
    expect(new Set(specs.map((s: Rec) => s.status))).toEqual(
      new Set(['DRAFT', 'APPROVED', 'DISPATCHED', 'DONE']),
    );
    expect(specs.find((s: Rec) => s.status === 'DRAFT')?.specFile).toBeUndefined();
    expect(call('GET', '/projects/seeded/discovery/interviews')).toHaveLength(3);
    // A second read does not seed again.
    expect(call('GET', '/projects/seeded/discovery/specs')).toHaveLength(specs.length);
    // The webhooks spec stands for a branch that is not merged yet: dispatch stops there.
    const outcomes = call('POST', '/projects/seeded/discovery/dispatch', { workflowId: 'wf' });
    expect(outcomes.at(-1)).toMatchObject({ result: 'NOT_ON_BASE_BRANCH' });
  });

  it('runs an interview through to an approved and dispatched spec', () => {
    const project = '/projects/p1/discovery';
    const started = call('POST', `${project}/interviews`, {
      templateId: 'tpl-project',
      featureRequest: 'F',
    });
    expect(started).toMatchObject({ status: 'ACTIVE', title: 'F', projectId: 'p1' });
    expect(call('POST', `${project}/interviews`, { templateId: 'tpl-project' })).toMatchObject({
      title: 'New project',
    });
    expect(() => call('POST', `${project}/interviews`, { templateId: 'missing' })).toThrow(
      MockError,
    );
    const id = String(started.id);
    expect(call('GET', `${project}/interviews/${id}`)).toMatchObject({ id });
    expect(() => call('GET', `/projects/other/discovery/interviews/${id}`)).toThrow(MockError);

    const questionCount = (call('GET', '/discovery-templates') as Rec[]).find(
      (t) => t.id === 'tpl-project',
    )?.questions as unknown[];
    let done = call('POST', `${project}/interviews/${id}/answers`, { answer: 'a' });
    expect(done).toMatchObject({ status: 'ACTIVE' });
    for (let i = 1; i < questionCount.length; i += 1) {
      done = call('POST', `${project}/interviews/${id}/answers`, { answer: 'a' });
    }
    expect(done).toMatchObject({ status: 'COMPLETE', currentQuestion: '' });

    expect(call('POST', `${project}/interviews/${id}/generate`)).toMatchObject({
      status: 'GENERATED',
    });
    const generated = call('GET', `${project}/specs`).find((s: Rec) => s.interviewId === id) as Rec;
    const specId = String(generated.id);
    expect(call('GET', `${project}/graph`).nodes).toContainEqual(
      expect.objectContaining({ id: specId, ready: false }),
    );

    const approved = call('POST', `${project}/specs/${specId}/approve`);
    expect(approved).toMatchObject({ status: 'APPROVED' });
    expect(String(approved.specFile)).toMatch(/^\d{3}-.+\/spec\.md$/);
    expect(String(approved.pullRequestUrl)).toContain(String(approved.branch));
    expect(call('GET', `${project}/dispatch-proposal`)).toContainEqual(
      expect.objectContaining({ specId, specFile: approved.specFile }),
    );
    // Let the seeded spec that simulates an unmerged branch through, so dispatch reaches the new one.
    for (const seeded of call('GET', `${project}/specs`) as Rec[]) {
      if (seeded.slug === 'webhooks') seeded.status = 'DONE';
    }
    expect(call('POST', `${project}/dispatch`, { workflowId: 'wf' })).toContainEqual(
      expect.objectContaining({ specId, result: 'QUEUED' }),
    );
    expect(() => call('POST', `${project}/specs/nope/approve`)).toThrow(MockError);
  });
});
