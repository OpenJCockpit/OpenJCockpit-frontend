import { describe, expect, it } from 'vitest';
import { isAppDefinition } from '@openjcockpit/hub-contract';
import { controltowerApp } from './index';
import { controltowerRoutes } from './controltowerRoutes';

describe('controltowerApp', () => {
  it('is a valid app definition with a widget and no settings sections', () => {
    expect(isAppDefinition(controltowerApp)).toBe(true);
    expect(controltowerApp).toMatchObject({ id: 'controltower', route: '/controltower' });
    expect(controltowerApp.requiredPermissions).toEqual([]);
    expect(controltowerApp.widgets?.[0]?.link).toBe('/controltower/queue');
    // The project's repository and the policies are configured in OpenJCockpit itself.
    expect(controltowerApp.settings).toBeUndefined();
  });

  it('loads its routes and every lazy component', async () => {
    expect(await controltowerApp.loadRoutes()).toBe(controltowerRoutes);
    expect((await controltowerApp.widgets![0]!.component()).default).toBeTypeOf('function');
  });
});
