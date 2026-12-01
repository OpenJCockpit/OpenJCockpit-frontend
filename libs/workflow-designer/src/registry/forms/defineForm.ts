import type { ComponentType } from 'react';

import type { ConfigFormProps } from '../types';

/** Erases the config type so forms for different node types fit one registry field. */
export function defineForm<C>(
  component: ComponentType<ConfigFormProps<C>>,
): ComponentType<ConfigFormProps> {
  return component as ComponentType<ConfigFormProps>;
}
