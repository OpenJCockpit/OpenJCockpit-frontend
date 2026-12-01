import { useState } from 'react';

import { Trans, useTranslation } from '@openjcockpit/i18n';

import { selectVariableUsage, useWorkflowStore, useWorkflowStoreApi } from '../../store';
import Dialog, { DialogActions } from '../shared/Dialog';
import { useFocusIssue } from '../problems/useFocusIssue';
import { useUiStore } from '../uiStore';
import VariableRow from './VariableRow';
import styles from './Variables.module.scss';

export default function VariablesDialog() {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const open = useUiStore((s) => s.variablesOpen);
  const setOpen = useUiStore((s) => s.setVariablesOpen);
  const variables = useWorkflowStore((s) => s.variables);
  const usage = useWorkflowStore(selectVariableUsage);
  const focusIssue = useFocusIssue();
  const [added, setAdded] = useState<string>();
  if (!open) return null;

  const counts = new Map<string, number>();
  for (const v of variables) counts.set(v.name, (counts.get(v.name) ?? 0) + 1);

  const goTo = (nodeId: string) => {
    setOpen(false);
    focusIssue({ level: 'error', code: 'variable.use', message: '', nodeId });
  };

  return (
    <Dialog title={t('variables.title')} onClose={() => setOpen(false)}>
      {variables.length === 0 ? (
        <p className={styles.empty}>
          <Trans
            ns="workflowDesigner"
            i18nKey="variables.empty"
            components={{ code: <code /> }}
            values={{ example: '{{$vars.name}}' }}
          />
        </p>
      ) : (
        <ul className={styles.list}>
          {variables.map((variable, i) => (
            <VariableRow
              key={i}
              variable={variable}
              duplicate={(counts.get(variable.name) ?? 0) > 1}
              uses={usage.get(variable.name) ?? []}
              autoFocusName={variable.name === added}
              onGoToNode={goTo}
            />
          ))}
        </ul>
      )}
      <DialogActions>
        <button type="button" onClick={() => setAdded(workflowStore.getState().addVariable())}>
          {t('variables.add')}
        </button>
      </DialogActions>
    </Dialog>
  );
}
