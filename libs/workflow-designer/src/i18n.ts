import type { Resource } from '@openjcockpit/i18n';
import en from './locales/en.json';

export const workflowDesignerResources: Resource = { en };

declare module '@openjcockpit/i18n' {
  interface Resources {
    workflowDesigner: (typeof en)['workflowDesigner'];
  }
}
