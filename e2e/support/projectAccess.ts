/**
 * Projects are open only to administrators and to the accounts linked to them
 * (backend `docs/readme/governance/authorization-model.md#project-access`).
 * The `e2e` user is not an administrator, and Keycloak assigns user ids at
 * realm import, so the link cannot be seeded by Flyway. globalSetup therefore
 * links the e2e account to the seeded project through the admin-only API.
 *
 * Tokens obtained here are used only as `Authorization: Bearer` header values
 * and are never logged or returned (see the contract in `keycloak.ts`).
 */

import { env } from './env.js';
import { requestAccessToken } from './keycloak.js';
import { SEEDED_PROJECT_ID } from './seedData.js';

const ALREADY_LINKED = 409;

async function accessTokenFor(role: string, username: string, password: string): Promise<string> {
  const result = await requestAccessToken(username, password);
  if (!result.ok || result.accessToken === undefined) {
    throw new Error(
      `Project access setup failed: Direct Access Grant for the ${role} user "${username}" ` +
        `returned HTTP ${result.status}.`,
    );
  }
  return result.accessToken;
}

function subjectOf(accessToken: string): string {
  const payload = accessToken.split('.')[1] ?? '';
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    sub?: unknown;
  };
  if (typeof claims.sub !== 'string' || claims.sub === '') {
    throw new Error('Project access setup failed: the e2e access token carries no "sub" claim.');
  }
  return claims.sub;
}

/** Links the e2e account to the seeded project. Idempotent: an existing link is accepted. */
export async function linkE2eAccountToSeededProject(): Promise<void> {
  const accountId = subjectOf(await accessTokenFor('e2e', env.username, env.password));
  const adminToken = await accessTokenFor('admin', env.adminUsername, env.adminPassword);

  const response = await fetch(
    `${env.apiBaseUrl}/api/projects/${SEEDED_PROJECT_ID}/account-links`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, displayName: env.username }),
    },
  );
  await response.text().catch(() => undefined);

  if (!response.ok && response.status !== ALREADY_LINKED) {
    throw new Error(
      `Project access setup failed: linking "${env.username}" to the seeded project ` +
        `${SEEDED_PROJECT_ID} as "${env.adminUsername}" returned HTTP ${response.status}.`,
    );
  }
}
