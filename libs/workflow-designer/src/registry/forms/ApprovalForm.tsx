import { defineForm } from './defineForm';
import { NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';

type ApprovalConfig = {
  prompt: string;
  assignedTo?: string;
  timeoutMs?: number;
  timeoutBehavior?: 'reject' | 'proceed';
};

const TIMEOUT_BEHAVIORS = [
  { value: 'reject', label: 'Reject' },
  { value: 'proceed', label: 'Proceed' },
];

function ApprovalFormImpl({ config, issues, onChange }: ConfigFormProps<ApprovalConfig>) {
  return (
    <>
      <TemplatedInput
        multiline
        label="Prompt"
        path="prompt"
        issues={issues}
        value={config.prompt}
        onChange={(prompt) => onChange({ prompt })}
      />
      <TemplatedInput
        label="Assigned to"
        path="assignedTo"
        issues={issues}
        value={config.assignedTo ?? ''}
        onChange={(v) => onChange({ assignedTo: v === '' ? undefined : v })}
      />
      <NumberField
        label="Timeout (ms)"
        path="timeoutMs"
        issues={issues}
        integer
        min={1}
        value={config.timeoutMs}
        onChange={(timeoutMs) => onChange({ timeoutMs })}
      />
      <SelectField
        label="On timeout"
        path="timeoutBehavior"
        issues={issues}
        value={config.timeoutBehavior ?? ''}
        placeholder="—"
        options={TIMEOUT_BEHAVIORS}
        onChange={(v) =>
          onChange({ timeoutBehavior: v === '' ? undefined : (v as 'reject' | 'proceed') })
        }
      />
    </>
  );
}

export const ApprovalForm = defineForm<ApprovalConfig>(ApprovalFormImpl);
