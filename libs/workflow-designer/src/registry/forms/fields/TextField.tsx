import type { HTMLAttributes, ReactNode, Ref } from 'react';

import { FieldShell, type FieldProps } from './FieldShell';

/** Extra attributes for the control, so a wrapper (autocomplete) can attach behaviour without a new field type. */
export type ControlExtras = HTMLAttributes<HTMLElement> & {
  ref?: Ref<HTMLInputElement & HTMLTextAreaElement>;
};

export interface TextFieldProps extends FieldProps {
  value: string;
  onChange(value: string): void;
  className?: string;
  spellCheck?: boolean;
  error?: string; // local message, shown with the matching issues
  controlProps?: ControlExtras;
  /** Rendered right after the control, inside the field. */
  adornment?: ReactNode;
}

export function TextField({
  value,
  onChange,
  disabled,
  required,
  className,
  spellCheck,
  controlProps,
  adornment,
  ...shell
}: TextFieldProps) {
  return (
    <FieldShell {...shell} required={required}>
      {(control) => (
        <>
          <input
            {...control}
            {...controlProps}
            type="text"
            className={className}
            value={value}
            disabled={disabled}
            required={required}
            spellCheck={spellCheck}
            onChange={(e) => onChange(e.target.value)}
          />
          {adornment}
        </>
      )}
    </FieldShell>
  );
}
