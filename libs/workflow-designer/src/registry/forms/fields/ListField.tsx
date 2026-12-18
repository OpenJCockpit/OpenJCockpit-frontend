import { useId, type ReactNode } from 'react';

import { fieldMessages } from './fieldMessages';
import { Messages, type FieldProps } from './FieldShell';
import styles from '../forms.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

export interface ListFieldProps<T> extends Pick<
  FieldProps,
  'label' | 'path' | 'hint' | 'issues' | 'disabled'
> {
  items: T[];
  onChange(items: T[]): void;
  itemLabel: string; // "Question" → legend "Question 2", buttons "Remove question 2"
  renderItem(item: T, index: number, update: (next: T) => void): ReactNode;
  createItem(items: T[]): T;
  insertAt?(items: T[]): number; // where Add puts the new row; default is the end
}

/** Rows are keyed by index: ids inside a row are editable, and every field is controlled. */
export function ListField<T>({
  label,
  path,
  hint,
  issues,
  disabled,
  items,
  onChange,
  itemLabel,
  renderItem,
  createItem,
  insertAt,
}: ListFieldProps<T>) {
  const { t } = useTranslation('workflowDesigner');
  const uid = useId();
  const titleId = `${uid}-title`;
  const errorId = `${uid}-error`;
  const messages = fieldMessages(t, issues, path);
  const noun = itemLabel.toLowerCase();

  const move = (from: number, to: number) => {
    const next = items.slice();
    [next[from], next[to]] = [next[to]!, next[from]!];
    onChange(next);
  };

  const add = () => {
    const at = insertAt ? insertAt(items) : items.length;
    onChange([...items.slice(0, at), createItem(items), ...items.slice(at)]);
  };

  return (
    <div role="group" aria-labelledby={titleId} className={styles.listField}>
      <div id={titleId} className={styles.listTitle}>
        {label}
      </div>
      {hint && <div className={styles.hint}>{hint}</div>}
      {items.map((item, i) => (
        <fieldset key={i} className={styles.listRow} disabled={disabled}>
          <legend>{`${itemLabel} ${i + 1}`}</legend>
          {renderItem(item, i, (next) => onChange(items.map((x, j) => (j === i ? next : x))))}
          <div className={styles.rowActions}>
            <button
              type="button"
              aria-label={t('list.moveUp', { noun, index: i + 1 })}
              disabled={i === 0}
              onClick={() => move(i, i - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={t('list.moveDown', { noun, index: i + 1 })}
              disabled={i === items.length - 1}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label={t('list.removeItem', { noun, index: i + 1 })}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              {t('list.remove')}
            </button>
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className={styles.addButton}
        disabled={disabled}
        aria-describedby={messages.length > 0 ? errorId : undefined}
        onClick={add}
      >
        {`Add ${noun}`}
      </button>
      <Messages id={errorId} messages={messages} />
    </div>
  );
}
