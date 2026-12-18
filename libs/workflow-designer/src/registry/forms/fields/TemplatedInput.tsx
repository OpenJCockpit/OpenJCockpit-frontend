import {
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

import { applyCompletion, complete, referenceQueryAt } from './referenceCompletion';
import { caretCoordinates } from './caretCoordinates';
import { ReferenceContext } from './ReferenceContext';
import { TextAreaField } from './TextAreaField';
import { TextField, type TextFieldProps } from './TextField';
import styles from '../forms.module.scss';
import { cssVars } from '@openjcockpit/ui';
import { useTranslation } from '@openjcockpit/i18n';

/** A text field that allows {{ }} references, with autocomplete when a ReferenceContext is provided. */
export function TemplatedInput({
  multiline,
  hint,
  ...props
}: TextFieldProps & { multiline?: boolean }) {
  const { t } = useTranslation('workflowDesigner');
  const Field = multiline ? TextAreaField : TextField;
  const autocomplete = useReferenceAutocomplete(
    props.value,
    props.onChange,
    props.disabled,
    multiline,
  );
  return (
    <Field
      {...props}
      {...autocomplete}
      hint={hint ?? t('forms.templatedHint', { reference: '{{node.field}}' })}
      className={styles.mono}
      spellCheck={false}
    />
  );
}

type Control = HTMLInputElement & HTMLTextAreaElement;

/** Where the suggestion list sits under the caret (multiline fields only). */
function measureAnchor(el: Control, caret: number, multiline?: boolean) {
  if (!multiline) return undefined;
  const c = caretCoordinates(el, caret);
  return { top: el.offsetTop + c.top + c.height, left: el.offsetLeft + c.left };
}

/** Props for the field: the control's combobox wiring and the listbox. Empty outside a ReferenceContext. */
function useReferenceAutocomplete(
  value: string,
  onChange: (v: string) => void,
  disabled?: boolean,
  multiline?: boolean,
) {
  const ctx = useContext(ReferenceContext);
  const listId = useId();
  const ref = useRef<Control>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [activeState, setActiveState] = useState<{ query?: string; index: number }>({ index: 0 });
  const [anchor, setAnchor] = useState<{ top: number; left: number } | undefined>(undefined);
  const [dismissedAt, setDismissedAt] = useState<number | undefined>(undefined);
  const [composing, setComposing] = useState(false);
  const pendingCaret = useRef<number | undefined>(undefined);

  const query = useMemo(
    () => (ctx && focused && !disabled ? referenceQueryAt(value, caret) : undefined),
    [ctx, focused, disabled, value, caret],
  );
  const items = useMemo(
    () => (ctx && query ? complete(query.query, ctx.completion) : []),
    [ctx, query],
  );
  // The highlighted option resets whenever the query text changes.
  const active = activeState.query === query?.query ? activeState.index : 0;
  const setActive = (update: (i: number) => number) =>
    setActiveState({ query: query?.query, index: update(active) });
  const open = items.length > 0 && query !== undefined && query.start !== dismissedAt && !composing;

  // Put the caret where the accepted completion ends, once React has written the new value.
  useLayoutEffect(() => {
    if (pendingCaret.current === undefined || !ref.current) return;
    ref.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    setCaret(pendingCaret.current);
    setAnchor(measureAnchor(ref.current, pendingCaret.current, multiline));
    pendingCaret.current = undefined;
  }, [multiline, value]);

  if (!ctx) return {};

  const sync = () => {
    const el = ref.current;
    if (el?.selectionStart == null) return;
    setCaret(el.selectionStart);
    setAnchor(measureAnchor(el, el.selectionStart, multiline));
  };

  const accept = (index: number) => {
    const item = items[index];
    if (!item || !query) return;
    const next = applyCompletion(value, caret, query.start, item);
    // The insert is its own undo step; typing before and after it coalesces as usual.
    ctx.endTypingRun();
    pendingCaret.current = next.caret;
    onChange(next.text);
    ctx.endTypingRun();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      accept(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setDismissedAt(query?.start);
    }
  };

  const optionId = (i: number) => `${listId}-${i}`;
  return {
    controlProps: {
      ref,
      role: 'combobox' as const,
      'aria-autocomplete': 'list' as const,
      'aria-expanded': open,
      'aria-controls': open ? listId : undefined,
      'aria-activedescendant': open ? optionId(active) : undefined,
      onKeyDown,
      onKeyUp: sync,
      onSelect: sync,
      onClick: sync,
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: () => {
        setComposing(false);
        sync();
      },
    },
    adornment: open ? (
      <ul
        id={listId}
        role="listbox"
        className={styles.refList}
        {...cssVars({ '--wfd-anchor-top': anchor?.top, '--wfd-anchor-left': anchor?.left })}
      >
        {items.map((item, i) => (
          <li
            key={item.insert}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            className={styles.refItem}
            // mousedown, not click: the field must keep focus.
            onMouseDown={(e) => {
              e.preventDefault();
              accept(i);
            }}
          >
            <span className={styles.mono}>{item.insert}</span>
            {item.detail && <span className={styles.refHint}>{item.detail}</span>}
          </li>
        ))}
      </ul>
    ) : undefined,
  };
}
