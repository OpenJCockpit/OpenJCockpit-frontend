import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { applyCompletion, complete, referenceQueryAt } from './referenceCompletion';
import { caretCoordinates } from './caretCoordinates';
import { ReferenceContext } from './ReferenceContext';
import { TextAreaField } from './TextAreaField';
import { TextField, type TextFieldProps } from './TextField';

const DEFAULT_HINT = 'Use {{node.field}} to insert a value from an earlier node.';

/** A text field that allows {{ }} references, with autocomplete when a ReferenceContext is provided. */
export function TemplatedInput({ multiline, hint, ...props }: TextFieldProps & { multiline?: boolean }) {
  const Field = multiline ? TextAreaField : TextField;
  const autocomplete = useReferenceAutocomplete(props.value, props.onChange, props.disabled, multiline);
  return <Field {...props} {...autocomplete} hint={hint ?? DEFAULT_HINT} className="mono" spellCheck={false} />;
}

type Control = HTMLInputElement & HTMLTextAreaElement;

/** Props for the field: the control's combobox wiring and the listbox. Empty outside a ReferenceContext. */
function useReferenceAutocomplete(value: string, onChange: (v: string) => void, disabled?: boolean, multiline?: boolean) {
  const ctx = useContext(ReferenceContext);
  const listId = useId();
  const ref = useRef<Control>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number>();
  const [composing, setComposing] = useState(false);
  const pendingCaret = useRef<number>();

  const query = useMemo(() => (ctx && focused && !disabled ? referenceQueryAt(value, caret) : undefined), [ctx, focused, disabled, value, caret]);
  const items = useMemo(() => (ctx && query ? complete(query.query, ctx.completion) : []), [ctx, query]);
  const open = items.length > 0 && query !== undefined && query.start !== dismissedAt && !composing;

  useEffect(() => setActive(0), [query?.query]);

  // Put the caret where the accepted completion ends, once React has written the new value.
  useLayoutEffect(() => {
    if (pendingCaret.current === undefined || !ref.current) return;
    ref.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    setCaret(pendingCaret.current);
    pendingCaret.current = undefined;
  }, [value]);

  if (!ctx) return {};

  const sync = () => {
    if (ref.current?.selectionStart != null) setCaret(ref.current.selectionStart);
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
  const anchor = open && multiline && ref.current ? caretCoordinates(ref.current, caret) : undefined;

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
        className="ref-list"
        style={anchor ? { top: (ref.current?.offsetTop ?? 0) + anchor.top + anchor.height, left: (ref.current?.offsetLeft ?? 0) + anchor.left } : undefined}
      >
        {items.map((item, i) => (
          <li
            key={item.insert}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            className="ref-list__item"
            // mousedown, not click: the field must keep focus.
            onMouseDown={(e) => {
              e.preventDefault();
              accept(i);
            }}
          >
            <span className="mono">{item.insert}</span>
            {item.detail && <span className="ref-list__hint">{item.detail}</span>}
          </li>
        ))}
      </ul>
    ) : undefined,
  };
}
