import { ADMIN_PERMISSION } from '@openjcockpit/hub-contract';

/**
 * Realm roles that may change ControlTower data (ai-control-service maps its routes to the operator role, which
 * admin implies); the backend enforces them, the UI only hides what would answer 403.
 */
export const CONTROLTOWER_WRITE_ROLES: readonly string[] = [
  'openjcockpit-operator',
  ADMIN_PERMISSION,
];
