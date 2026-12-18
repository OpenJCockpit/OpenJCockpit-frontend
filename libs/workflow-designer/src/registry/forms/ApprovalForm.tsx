import { defineForm } from './defineForm';
import { NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import { useTranslation } from '@openjcockpit/i18n';

type ApprovalConfig = {
  prompt: string;
  assignedTo?: string;
  timeoutMs?: number;
  timeoutBehavior?: 'reject' | 'proceed';
};

function ApprovalFormImpl({ config, issues, onChange }: ConfigFormProps<ApprovalConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const timeoutBehaviors = [
    { value: 'reject', label: t('approvalForm.reject') },
    { value: 'proceed', label: t('approvalForm.proceed') },
  ];
  return (
    <>
      <TemplatedInput
        multiline
        label={t('forms.prompt')}
        path="prompt"
        issues={issues}
        value={config.prompt}
        onChange={(prompt) => onChange({ prompt })}
      />
      <TemplatedInput
        label={t('approvalForm.assignedTo')}
        path="assignedTo"
        issues={issues}
        value={config.assignedTo ?? ''}
        onChange={(v) => onChange({ assignedTo: v === '' ? undefined : v })}
      />
      <NumberField
        label={t('approvalForm.timeout')}
        path="timeoutMs"
        issues={issues}
        integer
        min={1}
        value={config.timeoutMs}
        onChange={(timeoutMs) => onChange({ timeoutMs })}
      />
      <SelectField
        label={t('approvalForm.onTimeout')}
        path="timeoutBehavior"
        issues={issues}
        value={config.timeoutBehavior ?? ''}
        placeholder="—"
        options={timeoutBehaviors}
        onChange={(v) =>
          onChange({ timeoutBehavior: v === '' ? undefined : (v as 'reject' | 'proceed') })
        }
      />
    </>
  );
}

export const ApprovalForm = defineForm<ApprovalConfig>(ApprovalFormImpl);
