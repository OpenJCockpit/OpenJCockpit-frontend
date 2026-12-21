import { registerRemotes } from '@module-federation/enhanced/runtime';
import type { LoadRemoteApp } from '@openjcockpit/hub-contract';
import { loadOne } from './loadRemoteApps';
import { fetchAllowedOrigins, isAllowedOrigin } from './manifest';

/** Loads one app by URL, with the same origin check, validation and timeout as the apps in the manifest. */
export const loadRemoteAppFrom: LoadRemoteApp = async (name, manifestUrl) => {
  if (!isAllowedOrigin(manifestUrl, await fetchAllowedOrigins(), import.meta.env.DEV)) {
    throw new Error(`Remote "${name}" rejected: origin of ${manifestUrl} is not allowed`);
  }
  registerRemotes([{ name, entry: new URL(manifestUrl, window.location.href).href }]);
  const [app] = await loadOne(name);
  return app!;
};
