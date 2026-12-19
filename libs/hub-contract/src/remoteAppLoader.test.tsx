import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RemoteAppLoaderContext, useRemoteAppLoader } from './remoteAppLoader';

describe('useRemoteAppLoader', () => {
  it('returns the loader of the host', () => {
    const load = vi.fn();
    const { result } = renderHook(() => useRemoteAppLoader(), {
      wrapper: ({ children }) => (
        <RemoteAppLoaderContext.Provider value={load}>{children}</RemoteAppLoaderContext.Provider>
      ),
    });
    expect(result.current).toBe(load);
  });

  it('rejects in a host without one', async () => {
    const { result } = renderHook(() => useRemoteAppLoader());
    await expect(result.current('a', '/a')).rejects.toThrow('cannot load apps');
  });
});
