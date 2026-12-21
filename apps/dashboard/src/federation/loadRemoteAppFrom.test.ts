import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const runtime = vi.hoisted(() => ({ loadRemote: vi.fn(), registerRemotes: vi.fn() }));
vi.mock('@module-federation/enhanced/runtime', () => runtime);

import { loadRemoteAppFrom } from './loadRemoteAppFrom';

describe('loadRemoteAppFrom', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ federation: {} })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('registers and loads an app from this origin', async () => {
    const app = { id: 'a', route: '/a', loadRoutes: () => Promise.resolve([]) };
    runtime.loadRemote.mockResolvedValue({ app });
    await expect(loadRemoteAppFrom('rt', '/api/x/mf-manifest.json')).resolves.toBe(app);
    expect(runtime.registerRemotes).toHaveBeenCalledWith([
      { name: 'rt', entry: `${window.location.origin}/api/x/mf-manifest.json` },
    ]);
    expect(runtime.loadRemote).toHaveBeenCalledWith('rt/app');
  });

  it('refuses another origin and anything that is not an app', async () => {
    await expect(loadRemoteAppFrom('rt', 'https://evil.example/m.json')).rejects.toThrow(
      'not allowed',
    );
    expect(runtime.registerRemotes).not.toHaveBeenCalled();
    runtime.loadRemote.mockResolvedValue({ app: {} });
    await expect(loadRemoteAppFrom('rt', '/m.json')).rejects.toThrow('valid app');
  });
});
