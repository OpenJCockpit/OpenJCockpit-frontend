import { useEffect, useRef, useState } from 'react';

import {
  SLUG_PATTERN,
  type Variable,
  type VariableType,
} from '@openjcockpit/workflow-designer-core';
import { type VariableUse, useWorkflowStoreApi } from '../../store';
import { coerceDefault } from '../../store/variables';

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
  const workflowStore = useWorkflowStoreApi();
  const { name, type } = variable;
  const [nameDraft, setNameDraft] = useState(name);
  const [defaultDraft, setDefaultDraft] = useState(draftOf(variable));
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [showUses, setShowUses] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Follow the store (undo, another workflow, a rename elsewhere).
  useEffect(() => {
    setNameDraft(name);
    setError(undefined);
  }, [name]);
  useEffect(() => {
    setDefaultDraft(draftOf(variable));
  }, [variable.default, type]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!autoFocusName) return;
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const commitName = () => {
    if (nameDraft === name) return setError(undefined);
    const result = workflowStore.getState().renameVariable(name, nameDraft);
    if (result.ok) return setError(undefined);
    setError(
      result.reason === 'invalid-name'
        ? 'Use lowercase letters, digits and underscores, starting with a letter.'
        : result.reason === 'duplicate-name'
          ? 'Another variable already uses this name.'
          : 'Variable not found.',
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
      else setNote('Not a number.');
    } else if (type === 'json') {
      try {
        setDefault(JSON.parse(defaultDraft));
      } catch {
        setNote('Invalid JSON.');
      }
    } else {
      setDefault(defaultDraft);
    }
  };

  const changeType = (next: VariableType) => {
    setNote(
      variable.default !== undefined && coerceDefault(variable.default, next) === undefined
        ? 'Default cleared.'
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
    <li className="variables__row">
      <div className="variables__fields">
        <input
          ref={nameRef}
          aria-label="Variable name"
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
          aria-label="Type"
          value={type}
          onChange={(e) => changeType(e.target.value as VariableType)}
        >
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {type === 'boolean' ? (
          <span className="variables__bool">
            <input
              type="checkbox"
              aria-label="Default"
              checked={variable.default === true}
              onChange={(e) => setDefault(e.target.checked)}
            />
            {variable.default !== undefined && (
              <button
                type="button"
                aria-label="Clear default"
                onClick={() => setDefault(undefined)}
              >
                ×
              </button>
            )}
          </span>
        ) : type === 'json' ? (
          <textarea
            aria-label="Default"
            rows={2}
            value={defaultDraft}
            onChange={(e) => setDefaultDraft(e.target.value)}
            onBlur={commitText}
            spellCheck={false}
          />
        ) : (
          <input
            aria-label="Default"
            type={type === 'number' ? 'number' : 'text'}
            placeholder="no default"
            value={defaultDraft}
            onChange={(e) => setDefaultDraft(e.target.value)}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitText();
            }}
          />
        )}
        <button type="button" aria-label={`Delete ${name}`} onClick={remove}>
          Delete
        </button>
      </div>
      {error && (
        <p id={errorId} className="variables__error" role="alert">
          {error}
        </p>
      )}
      {duplicate && !error && (
        <p className="variables__error" role="alert">
          More than one variable is named &quot;{name}&quot;.
        </p>
      )}
      {note && (
        <p className="variables__note" role="status">
          {note}
        </p>
      )}
      {confirmDelete && (
        <p className="variables__error" role="alert">
          Used by {uses.length} {uses.length === 1 ? 'field' : 'fields'}. References will show as
          errors.{' '}
          <button type="button" onClick={() => workflowStore.getState().removeVariable(name)}>
            Delete anyway
          </button>{' '}
          <button type="button" onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </p>
      )}
      <div className="variables__uses">
        {uses.length === 0 ? (
          <span>Not used</span>
        ) : (
          <button type="button" aria-expanded={showUses} onClick={() => setShowUses(!showUses)}>
            Used by {uses.length} {uses.length === 1 ? 'field' : 'fields'}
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
