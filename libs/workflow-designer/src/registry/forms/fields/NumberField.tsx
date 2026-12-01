import { useEffect, useRef, useState } from 'react';

import { parseNumberInput } from '../patch';
import { FieldShell, type FieldProps } from './FieldShell';

export interface NumberFieldProps extends FieldProps {
  value: number | undefined;
  onChange(value: number | undefined): void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
}

const format = (v: number | undefined) => (v === undefined ? '' : String(v));

/** Keeps the typed text locally and commits only what parses. Range rules live in the node's `validate`. */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step,
  integer,
  disabled,
  required,
  ...shell
}: NumberFieldProps) {
  const [draft, setDraft] = useState(format(value));
  const [error, setError] = useState<string>();
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(format(value));
  }, [value]);

  return (
    <FieldShell {...shell} required={required} error={error}>
      {(control) => (
        <input
          {...control}
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          data-min={min}
          data-max={max}
          data-step={step}
          value={draft}
          disabled={disabled}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            const text = e.target.value;
            setDraft(text);
            const parsed = parseNumberInput(text);
            if (!parsed.ok) {
              setError('Enter a number.');
              return;
            }
            setError(undefined);
            onChange(parsed.value);
          }}
          onBlur={() => {
            focused.current = false;
            setDraft(format(value));
            setError(undefined);
          }}
        />
      )}
    </FieldShell>
  );
}
