import { builtInNodeTypes } from '@openjcockpit/workflow-designer-core';
import { defineForm } from './defineForm';
import { ListField, SelectField, TemplatedInput, TextField } from './fields';
import { nextName, setKey } from './patch';
import type { ConfigFormProps } from '../types';
import { useTranslation, type TFunction } from '@openjcockpit/i18n';

type Option = { id: string; label: string; description?: string };
type ScalePoint = { id: string; label: string };
type Question = {
  id: string;
  type: 'choice' | 'noul' | 'score';
  instructions: string;
  criteria?: { options?: Option[]; scale?: ScalePoint[] };
};
type JevConfig = {
  model: string;
  state: string;
  questions: Question[];
};

const jevDef = builtInNodeTypes.jev!;
const QUESTION_TYPES = (['choice', 'noul', 'score'] as const).map((t) => ({ value: t, label: t }));

const twoNewOptions = (): Option[] => [
  { id: 'option1', label: '' },
  { id: 'option2', label: '' },
];

function changeType(q: Question, type: Question['type']): Question {
  const next: Question = { ...q, type };
  if (type === 'choice') {
    const options = q.criteria?.options ?? twoNewOptions();
    next.criteria = { options };
  } else if (type === 'score') {
    next.criteria = { scale: q.criteria?.scale ?? [] };
  } else {
    delete next.criteria;
  }
  return next;
}

function handleHint(
  t: TFunction<'workflowDesigner'>,
  config: JevConfig,
  q: Question,
): string | undefined {
  const ports = jevDef.ports({ ...config, questions: [q] }).filter((p) => p.branch);
  return ports.length > 0
    ? t('hiddenForms.addsHandles', { handles: ports.map((p) => p.id).join(', ') })
    : undefined;
}

function JevFormImpl({ config, issues, onChange }: ConfigFormProps<JevConfig>) {
  const { t } = useTranslation('workflowDesigner');
  return (
    <>
      <TextField
        label={t('hiddenForms.model')}
        path="model"
        issues={issues}
        value={config.model}
        onChange={(model) => onChange({ model })}
      />
      <TemplatedInput
        multiline
        label={t('hiddenForms.state')}
        path="state"
        issues={issues}
        value={config.state}
        onChange={(state) => onChange({ state })}
      />
      <ListField
        label={t('hiddenForms.questions')}
        path="questions"
        issues={issues}
        itemLabel={t('hiddenForms.question')}
        items={config.questions}
        onChange={(questions) => onChange({ questions })}
        createItem={(items) => ({
          id: nextName(
            'question',
            items.map((q) => q.id),
          ),
          type: 'choice' as const,
          instructions: '',
          criteria: { options: twoNewOptions() },
        })}
        renderItem={(q, i, update) => {
          const at = `questions[${i}]`;
          const hint = q.type === 'choice' ? handleHint(t, config, q) : undefined;
          return (
            <>
              <TextField
                label={t('nodeHeader.id')}
                path={`${at}.id`}
                issues={issues}
                value={q.id}
                onChange={(id) => update({ ...q, id })}
              />
              <SelectField
                label={t('forms.type')}
                options={QUESTION_TYPES}
                value={q.type}
                onChange={(type) => update(changeType(q, type as Question['type']))}
              />
              <TemplatedInput
                multiline
                label={t('hiddenForms.instructions')}
                path={`${at}.instructions`}
                issues={issues}
                value={q.instructions}
                onChange={(instructions) => update({ ...q, instructions })}
              />
              {q.type === 'choice' && (
                <ListField
                  label={t('hiddenForms.options')}
                  path={`${at}.criteria.options`}
                  issues={issues}
                  hint={hint}
                  itemLabel={t('hiddenForms.option')}
                  items={q.criteria?.options ?? []}
                  onChange={(options) => update({ ...q, criteria: { ...q.criteria, options } })}
                  createItem={(items) => ({
                    id: nextName(
                      'option',
                      items.map((o) => o.id),
                    ),
                    label: '',
                  })}
                  renderItem={(o, j, updateOption) => (
                    <>
                      <TextField
                        label={t('nodeHeader.id')}
                        path={`${at}.criteria.options[${j}].id`}
                        issues={issues}
                        value={o.id}
                        onChange={(id) => updateOption({ ...o, id })}
                      />
                      <TextField
                        label={t('nodeHeader.label')}
                        value={o.label}
                        onChange={(label) => updateOption({ ...o, label })}
                      />
                      <TextField
                        label={t('hiddenForms.description')}
                        value={o.description ?? ''}
                        onChange={(d) =>
                          updateOption(setKey(o, 'description', d === '' ? undefined : d))
                        }
                      />
                    </>
                  )}
                />
              )}
              {q.type === 'score' && (
                <ListField
                  label={t('hiddenForms.scale')}
                  path={`${at}.criteria.scale`}
                  issues={issues}
                  hint={t('hiddenForms.scaleHint')}
                  itemLabel={t('hiddenForms.point')}
                  items={q.criteria?.scale ?? []}
                  onChange={(scale) => update({ ...q, criteria: { ...q.criteria, scale } })}
                  createItem={(items) => ({
                    id: nextName(
                      'point',
                      items.map((p) => p.id),
                    ),
                    label: '',
                  })}
                  renderItem={(p, j, updatePoint) => (
                    <>
                      <TextField
                        label={t('nodeHeader.id')}
                        path={`${at}.criteria.scale[${j}].id`}
                        issues={issues}
                        value={p.id}
                        onChange={(id) => updatePoint({ ...p, id })}
                      />
                      <TextField
                        label={t('nodeHeader.label')}
                        value={p.label}
                        onChange={(label) => updatePoint({ ...p, label })}
                      />
                    </>
                  )}
                />
              )}
            </>
          );
        }}
      />
    </>
  );
}

export const JevForm = defineForm<JevConfig>(JevFormImpl);
