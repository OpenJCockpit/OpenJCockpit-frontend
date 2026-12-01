import { builtInRetrievalSources, getRetrievalSource } from '@openjcockpit/workflow-designer-core';
import { defineForm } from './defineForm';
import { KeyValueField, NumberField, SelectField, TemplatedInput } from './fields';
import type { ConfigFormProps } from '../types';
import styles from './forms.module.scss';

type RetrievalConfig = {
  source: string;
  query: string;
  topK: number;
  filters?: Record<string, string>;
  minScore?: number;
};

const SOURCES = builtInRetrievalSources.map((s) => ({ value: s.id, label: s.label }));

function RetrievalFormImpl({ config, issues, onChange }: ConfigFormProps<RetrievalConfig>) {
  const source = getRetrievalSource(config.source);
  return (
    <>
      <SelectField
        label="Source"
        path="source"
        issues={issues}
        value={config.source}
        options={SOURCES}
        placeholder="Choose a source…"
        onChange={(source) => onChange({ source })}
      />
      {source?.description && <p className={styles.hint}>{source.description}</p>}
      <TemplatedInput
        label="Query"
        path="query"
        issues={issues}
        value={config.query}
        onChange={(query) => onChange({ query })}
      />
      <NumberField
        label="Top K"
        path="topK"
        issues={issues}
        integer
        min={1}
        value={config.topK}
        onChange={(topK) => onChange({ topK })}
      />
      <NumberField
        label="Min score"
        path="minScore"
        issues={issues}
        min={0}
        max={1}
        step={0.1}
        value={config.minScore}
        onChange={(minScore) => onChange({ minScore })}
      />
      <KeyValueField
        label="Filters"
        path="filters"
        issues={issues}
        value={config.filters ?? {}}
        onChange={(filters) => onChange({ filters })}
      />
    </>
  );
}

export const RetrievalForm = defineForm<RetrievalConfig>(RetrievalFormImpl);
