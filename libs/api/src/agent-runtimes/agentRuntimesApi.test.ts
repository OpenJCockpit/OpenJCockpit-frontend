import { afterEach, describe, expect, it, vi } from 'vitest';
import { agentRuntimeManifestUrl, deleteAgentRuntime, listAgentRuntimes } from './agentRuntimesApi';

describe('agent runtimes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the registered runtimes', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('[{"id":"main"}]'));
    vi.stubGlobal('fetch', fetch);
    await expect(listAgentRuntimes()).resolves.toEqual([{ id: 'main' }]);
    expect(fetch.mock.calls[0]![0]).toBe('/api/agent-runtimes');
  });

  it('deletes a runtime', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    await deleteAgentRuntime('main');
    expect(fetch.mock.calls[0]).toMatchObject(['/api/agent-runtimes/main', { method: 'DELETE' }]);
  });

  it('keeps an id inside its own path segment', () => {
    expect(agentRuntimeManifestUrl('main')).toBe('/api/agent-runtimes/main/ui/mf-manifest.json');
    expect(agentRuntimeManifestUrl('../x')).toBe('/api/agent-runtimes/..%2Fx/ui/mf-manifest.json');
  });
});
