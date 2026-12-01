import { useEffect, useRef, useState } from 'react';

import {
  SLUG_PATTERN,
  type Variable,
  type VariableType,
} from '@openjcockpit/workflow-designer-core';
import { type VariableUse, useWorkflowStoreApi } from '../../store';
import { coerceDefault } from '../../store/variables';
import styles from './Variables.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

const TYPES: VariableType[] = ['string', 'number', 'boolean', 'json'];

const draftOf = (v: Variable) =>
  v.default === undefined
    ? ''
    : v.type === 'json'
      ? JSON.stringify(v.default, null, 2)
      : String(v.default);

interface Props {
  variable: Variable;
  /** Another variable has the same name. */
  duplicate: boolean;
  uses: VariableUse[];
  /** Focus the name field on mount (a row just added). */
  autoFocusName?: boolean;
  onGoToNode(nodeId: string): void;
}

/** One variable. Name and default keep local drafts, so partial input never reaches the store. */
export default function VariableRow({
  variable,
  duplicate,
  uses,
  autoFocusName,
  onGoToNode,
}: Props) {
  const { t } = useTranslation('workflowDesigner');
  const workflowStore = useWorkflowStoreApi();
  const { name, type } = variable;
  const [nameDraft, setNameDraft] = useState(name);
  const [defaultDraft, setDefaultDraft] = useState(draftOf(variable));
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [showUses, setShowUses] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Follow the store (undo, another workflow, a rename elsewhere) by adjusting state while rendering.
  const [seenName, setSeenName] = useState(name);
  if (seenName !== name) {
    setSeenName(name);
    setNameDraft(name);
    setError(undefined);
  }
  const [seenDefault, setSeenDefault] = useState({ value: variable.default, type });
  if (seenDefault.value !== variable.default || seenDefault.type !== type) {
    setSeenDefault({ value: variable.default, type });
    setDefaultDraft(draftOf(variable));
  }

  useEffect(() => {
    if (!autoFocusName) return;
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [autoFocusName]);

  const commitName = () => {
    if (nameDraft === name) return setError(undefined);
    const result = workflowStore.getState().renameVariable(name, nameDraft);
    if (result.ok) return setError(undefined);
    setError(
      result.reason === 'invalid-name'
        ? t('variables.errors.invalidName')
        : result.reason === 'duplicate-name'
          ? t('variables.errors.duplicateName')
          : t('variables.errors.notFound'),
    );
  };

  const setDefault = (value: unknown) => {
    setNote(undefined);
    workflowStore.getState().updateVariable(name, { default: value });
  };

  const commitText = () => {
    if (defaultDraft === draftOf(variable)) return;
    if (defaultDraft.trim() === '') return setDefault(undefined);
    if (type === 'number') {
      const n = Number(defaultDraft);
      if (Number.isFinite(n)) setDefault(n);
      else setNote(t('variables.notNumber'));
    } else if (type === 'json') {
      try {
        setDefault(JSON.parse(defaultDraft));
      } catch {
        setNote(t('variables.invalidJson'));
      }
    } else {
      setDefault(defaultDraft);
    }
  };

  const changeType = (next: VariableType) => {
    setNote(
      variable.default !== undefined && coerceDefault(variable.default, next) === undefined
        ? t('variables.defaultCleared')
        : undefined,
    );
    workflowStore.getState().updateVariable(name, { type: next });
  };

  const remove = () => {
    if (uses.length > 0 && !confirmDelete) return setConfirmDelete(true);
    workflowStore.getState().removeVariable(name);
  };

  const errorId = `${name}-err`;
  return (
    <li>
      <div className={styles.fields}>
        <input
          ref={nameRef}
          aria-label={t('variables.name')}
          aria-invalid={error !== undefined || duplicate}
          aria-describedby={error ? errorId : undefined}
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitName();
          }}
          spellCheck={false}
          pattern={SLUG_PATTERN.source}
        />
        <select
          aria-label={t('variables.type')}
          value={type}
          onChange={(e) => changeType(e.target.value as VariableType)}
        >
          {TYPES.map((typeName) => (
            <option key={typeName}>{typeName}</option>
          ))}
        </select>
        {type === 'boolean' ? (
          <span className={styles.bool}>
            <input
              type="checkbox"
              aria-label={t('variables.default')}
              checked={variable.default === true}
              onChange={(e) => setDefault(e.target.checked)}
            />
            {variable.default !== undefined && (
              <button
                type="button"
                aria-label={t('variables.clearDefault')}
                onClick={() => setDefault(undefined)}
              >
                ×
              </button>
            )}
          </span>
        ) : type === 'json' ? (
          <textarea
            aria-label={t('variables.default')}
            rows={2}
            value={defaultDraft}
            onChange={(e) => setDefaultDraft(e.target.value)}
            onBlur={commitText}
            spellCheck={false}
          />
        ) : (
          <input
            aria-label={t('variables.default')}
            type={type === 'number' ? 'number' : 'text'}
            placeholder={t('variables.noDefault')}
            value={defaultDraft}
            onChange={(e) => setDefaultDraft(e.target.value)}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitText();
            }}
          />
        )}
        <button type="button" aria-label={t('variables.deleteNamed', { name })} onClick={remove}>
          {t('variables.delete')}
        </button>
      </div>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
      {duplicate && !error && (
        <p className={styles.error} role="alert">
          {t('variables.duplicate', { name })}
        </p>
      )}
      {note && (
        <p className={styles.note} role="status">
          {note}
        </p>
      )}
      {confirmDelete && (
        <p className={styles.error} role="alert">
          {t('variables.deleteWarning', { count: uses.length })}{' '}
          <button type="button" onClick={() => workflowStore.getState().removeVariable(name)}>
            {t('variables.deleteAnyway')}
          </button>{' '}
          <button type="button" onClick={() => setConfirmDelete(false)}>
            {t('variables.cancel')}
          </button>
        </p>
      )}
      <div className={styles.uses}>
        {uses.length === 0 ? (
          <span>{t('variables.notUsed')}</span>
        ) : (
          <button type="button" aria-expanded={showUses} onClick={() => setShowUses(!showUses)}>
            {t('variables.usedBy', { count: uses.length })}
          </button>
        )}
        {showUses && (
          <ul>
            {uses.map((u) => (
              <li key={`${u.nodeId}:${u.path}`}>
                <button type="button" onClick={() => onGoToNode(u.nodeId)}>
                  {u.nodeId} · {u.path}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
