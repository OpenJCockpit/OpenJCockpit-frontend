import { defineForm } from './defineForm';
import { CheckboxField, ListField, TemplatedInput, TextField } from './fields';
import { nextName, setKey } from './patch';
import type { ConfigFormProps } from '../types';
import { useTranslation } from '@openjcockpit/i18n';

type Branch = { id: string; when?: string; else?: boolean };
type ConditionConfig = { branches: Branch[] };

const WHEN_HINT =
  'One comparison, e.g. {{jev1.urgency.choice}} == high. Operators: == != > >= < <= contains.';

function ConditionFormImpl({ config, issues, onChange }: ConfigFormProps<ConditionConfig>) {
  const { t } = useTranslation('workflowDesigner');
  return (
    <ListField
      label={t('conditionForm.branches')}
      path="branches"
      hint={t('conditionForm.hint')}
      issues={issues}
      itemLabel={t('conditionForm.branch')}
      items={config.branches}
      onChange={(branches) => onChange({ branches })}
      createItem={(items) => ({
        id: nextName(
          'branch',
          items.map((b) => b.id),
        ),
        when: '',
      })}
      insertAt={(items) => {
        const at = items.findIndex((b) => b.else);
        return at === -1 ? items.length : at;
      }}
      renderItem={(b, i, update) => (
        <>
          <TextField
            label={t('nodeHeader.id')}
            path={`branches[${i}].id`}
            issues={issues}
            value={b.id}
            onChange={(id) => update({ ...b, id })}
          />
          <CheckboxField
            label={t('conditionForm.else')}
            checked={b.else === true}
            onChange={(isElse) =>
              update(
                isElse
                  ? setKey(setKey(b, 'when', undefined), 'else', true)
                  : setKey(setKey(b, 'else', undefined), 'when', ''),
              )
            }
          />
          {!b.else && (
            <TemplatedInput
              label={t('conditionForm.when')}
              path={`branches[${i}].when`}
              issues={issues}
              hint={WHEN_HINT}
              value={b.when ?? ''}
              onChange={(when) => update({ ...b, when })}
            />
          )}
        </>
      )}
    />
  );
}

export const ConditionForm = defineForm<ConditionConfig>(ConditionFormImpl);
