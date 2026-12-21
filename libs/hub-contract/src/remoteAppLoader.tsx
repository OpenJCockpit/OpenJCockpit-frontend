import { createContext, useContext } from 'react';
import type { AppDefinition } from './appDefinition';

/**
 * Loads an app that is not in the host's manifest, from its federation manifest URL. Rejects when the origin is not
 * allowed, or the remote is down, slow or not an app. `name` must be unique per URL.
 */
export type LoadRemoteApp = (name: string, manifestUrl: string) => Promise<AppDefinition>;

export const RemoteAppLoaderContext = createContext<LoadRemoteApp>(() =>
  Promise.reject(new Error('This host cannot load apps by URL')),
);

/** For an app that mounts other apps it finds at run time, such as the frontend of an agent runtime. */
export function useRemoteAppLoader(): LoadRemoteApp {
  return useContext(RemoteAppLoaderContext);
}
