import { builtInRetrievalSources, getRetrievalSource } from '@openjcockpit/workflow-designer-core';
import { defineForm } from './defineForm';
import { KeyValueField, NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

type RetrievalConfig = {
  source: string;
  query: string;
  topK: number;
  filters?: Record<string, string>;
  minScore?: number;
};

const SOURCES = builtInRetrievalSources.map((s) => ({ value: s.id, label: s.label }));

function RetrievalFormImpl({ config, issues, onChange }: ConfigFormProps<RetrievalConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const source = getRetrievalSource(config.source);
  return (
    <>
      <SelectField
        label={t('hiddenForms.source')}
        path="source"
        issues={issues}
        value={config.source}
        options={SOURCES}
        placeholder={t('retrievalForm.choose')}
        onChange={(source) => onChange({ source })}
      />
      {source?.description && <p className={styles.hint}>{source.description}</p>}
      <TemplatedInput
        label={t('hiddenForms.query')}
        path="query"
        issues={issues}
        value={config.query}
        onChange={(query) => onChange({ query })}
      />
      <NumberField
        label={t('hiddenForms.topK')}
        path="topK"
        issues={issues}
        integer
        min={1}
        value={config.topK}
        onChange={(topK) => onChange({ topK })}
      />
      <NumberField
        label={t('hiddenForms.minScore')}
        path="minScore"
        issues={issues}
        min={0}
        max={1}
        step={0.1}
        value={config.minScore}
        onChange={(minScore) => onChange({ minScore })}
      />
      <KeyValueField
        label={t('hiddenForms.filters')}
        path="filters"
        issues={issues}
        value={config.filters ?? {}}
        onChange={(filters) => onChange({ filters })}
      />
    </>
  );
}

export const RetrievalForm = defineForm<RetrievalConfig>(RetrievalFormImpl);
