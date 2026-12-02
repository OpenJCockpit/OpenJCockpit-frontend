import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerControlTowerInterview,
  approveControlTowerSpec,
  createControlTowerSpecTemplate,
  createControlTowerTemplate,
  deleteControlTowerTemplate,
  dispatchControlTowerSpecs,
  generateControlTowerSpecs,
  getControlTowerGraph,
  getControlTowerInterview,
  getControlTowerQueueProposal,
  listControlTowerInterviews,
  listControlTowerSpecs,
  listControlTowerSpecTemplates,
  listControlTowerTemplates,
  startControlTowerInterview,
  updateControlTowerTemplate,
} from './controltowerApi';

const mockFetch = vi.fn();

function ok(body: unknown) {
  return { ok: true, status: 200, json: () => Promise.resolve(body) };
}
function fail(status: number, body?: unknown) {
  return {
    ok: false,
    status,
    json: () => (body ? Promise.resolve(body) : Promise.reject(new Error('not json'))),
  };
}

function lastCall() {
  const [url, init] = mockFetch.mock.calls.at(-1)!;
  return { url: url as string, init };
}

const discovery = '/api/projects/p%201/discovery';

describe('controltowerApi', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['listTemplates', () => listControlTowerTemplates(), '/api/discovery-templates'],
    ['listSpecTemplates', () => listControlTowerSpecTemplates(), '/api/discovery-spec-templates'],
    ['listInterviews', () => listControlTowerInterviews('p 1'), `${discovery}/interviews`],
    ['getInterview', () => getControlTowerInterview('p 1', 'i/1'), `${discovery}/interviews/i%2F1`],
    ['listSpecs', () => listControlTowerSpecs('p 1'), `${discovery}/specs`],
    ['getGraph', () => getControlTowerGraph('p 1'), `${discovery}/graph`],
    ['proposal', () => getControlTowerQueueProposal('p 1'), `${discovery}/dispatch-proposal`],
  ])('GETs %s without a body', async (_name, call, path) => {
    mockFetch.mockResolvedValueOnce(ok([]));
    await call();
    const { url, init } = lastCall();
    expect(url).toContain(path);
    expect(url).not.toContain('controltower-api');
    expect(init.method).toBe('GET');
    expect(init.body).toBeUndefined();
    expect(init.headers['Content-Type']).toBeUndefined();
  });

  it('forwards the abort signal on reads', async () => {
    mockFetch.mockResolvedValueOnce(ok([]));
    const controller = new AbortController();
    await listControlTowerSpecs('p1', controller.signal);
    expect(lastCall().init.signal).toBe(controller.signal);
  });

  it.each([
    [
      'createTemplate',
      () => createControlTowerTemplate({ name: 'T', kind: 'FEATURE', questions: [] }),
      'POST',
      '/api/discovery-templates',
    ],
    [
      'updateTemplate',
      () => updateControlTowerTemplate('t 1', { name: 'T', kind: 'FEATURE', questions: [] }),
      'PUT',
      '/api/discovery-templates/t%201',
    ],
    [
      'createSpecTemplate',
      () => createControlTowerSpecTemplate({ name: 'S', content: '# S' }),
      'POST',
      '/api/discovery-spec-templates',
    ],
    [
      'startInterview',
      () => startControlTowerInterview('p 1', { templateId: 't1' }),
      'POST',
      `${discovery}/interviews`,
    ],
    [
      'answer',
      () => answerControlTowerInterview('p 1', 'i1', 'yes'),
      'POST',
      `${discovery}/interviews/i1/answers`,
    ],
    [
      'generate',
      () => generateControlTowerSpecs('p 1', 'i1', { specTemplateId: 's1' }),
      'POST',
      `${discovery}/interviews/i1/generate`,
    ],
    ['dispatch', () => dispatchControlTowerSpecs('p 1', 'wf-1'), 'POST', `${discovery}/dispatch`],
  ])('sends %s as JSON', async (_name, call, method, path) => {
    mockFetch.mockResolvedValueOnce(ok({}));
    await call();
    const { url, init } = lastCall();
    expect(url).toContain(path);
    expect(init.method).toBe(method);
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('sends the answer and the dispatch workflow as the body', async () => {
    mockFetch.mockResolvedValueOnce(ok({}));
    await answerControlTowerInterview('p1', 'i1', 'yes');
    expect(JSON.parse(lastCall().init.body)).toEqual({ answer: 'yes' });
    mockFetch.mockResolvedValueOnce(ok([]));
    await dispatchControlTowerSpecs('p1', 'wf-1');
    expect(JSON.parse(lastCall().init.body)).toEqual({ workflowId: 'wf-1' });
  });

  it('generates specs without a body when no template is chosen', async () => {
    mockFetch.mockResolvedValueOnce(ok({}));
    await generateControlTowerSpecs('p1', 'i1');
    expect(lastCall().init.body).toBeUndefined();
  });

  it('DELETEs a template by its encoded id', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 204 });
    await deleteControlTowerTemplate('t 1');
    expect(lastCall().url).toContain('/api/discovery-templates/t%201');
    expect(lastCall().init.method).toBe('DELETE');
  });

  it('POSTs an approval without a body', async () => {
    mockFetch.mockResolvedValue(ok({}));
    await approveControlTowerSpec('p 1', 's 1');
    expect(lastCall().url).toContain(`${discovery}/specs/s%201/approve`);
    expect(lastCall().init.body).toBeUndefined();
  });

  it('keeps the code and readable reasons of a policy denial', async () => {
    mockFetch.mockResolvedValueOnce(
      fail(403, { code: 'POLICY_DENIED', message: 'Denied by policy: too few criteria' }),
    );
    await expect(approveControlTowerSpec('p1', 's1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'POLICY_DENIED',
      message: 'Denied by policy: too few criteria',
    });
  });

  it.each([
    ['approve', () => approveControlTowerSpec('p1', 's1'), 'Failed to approve the spec'],
    ['dispatch', () => dispatchControlTowerSpecs('p1', 'wf'), 'Failed to dispatch'],
    ['answer', () => answerControlTowerInterview('p1', 'i1', 'x'), 'Failed to send the answer'],
  ])('%s falls back to a status message when the body has none', async (_n, call, fallback) => {
    mockFetch.mockResolvedValueOnce(fail(502));
    await expect(call()).rejects.toMatchObject({ message: `${fallback}: 502`, status: 502 });
  });
});
