import type { ReactNode } from 'react';
import { WithTranslations } from '@openjcockpit/i18n';
import en from './locales/en.json';

// English is bundled; every other language is its own chunk, downloaded when it is first needed.
const locales = import.meta.glob<{ default: Record<string, unknown> }>([
  './locales/*.json',
  '!**/en.json',
]);

/** Registers the designer's namespace with the host's i18n instance; for use by a federated app. */
export function WithWorkflowDesignerTranslations({ children }: { children: ReactNode }) {
  return (
    <WithTranslations namespace="workflowDesigner" english={en.workflowDesigner} locales={locales}>
      {children}
    </WithTranslations>
  );
}
