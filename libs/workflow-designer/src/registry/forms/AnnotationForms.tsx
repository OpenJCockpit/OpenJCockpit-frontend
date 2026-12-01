import { useId } from 'react';

import { ANNOTATION_COLORS } from '@openjcockpit/workflow-designer-core';
import type { AnnotationFormProps } from '../types';
import styles from './forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

function ColorField({
  value,
  onChange,
}: {
  value: string;
  onChange(color: (typeof ANNOTATION_COLORS)[number]): void;
}) {
  const { t } = useTranslation('workflowDesigner');
  const name = useId();
  return (
    <div className={styles.field}>
      <span id={`${name}-label`}>{t('annotationForm.colour')}</span>
      <div role="radiogroup" aria-labelledby={`${name}-label`} className={styles.swatches}>
        {ANNOTATION_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={value === color}
            aria-label={color}
            title={color}
            className={styles.swatch}
            data-color={color}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </div>
  );
}

export function NoteForm({ annotation, onChange }: AnnotationFormProps) {
  const { t } = useTranslation('workflowDesigner');
  const id = useId();
  if (annotation.kind !== 'note') return null;
  return (
    <>
      <div className={styles.field}>
        <label htmlFor={id}>{t('annotationForm.text')}</label>
        <textarea
          id={id}
          rows={6}
          value={annotation.text}
          onChange={(e) => onChange({ text: e.target.value })}
        />
        <div className={styles.hint}>{t('annotationForm.noteHint')}</div>
      </div>
      <ColorField value={annotation.color} onChange={(color) => onChange({ color })} />
    </>
  );
}

export function GroupForm({ annotation, onChange }: AnnotationFormProps) {
  const { t } = useTranslation('workflowDesigner');
  const id = useId();
  if (annotation.kind !== 'group') return null;
  return (
    <>
      <div className={styles.field}>
        <label htmlFor={id}>{t('annotationForm.title')}</label>
        <input
          id={id}
          type="text"
          value={annotation.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <div className={styles.hint}>{t('annotationForm.groupHint')}</div>
      </div>
      <ColorField value={annotation.color} onChange={(color) => onChange({ color })} />
    </>
  );
}
