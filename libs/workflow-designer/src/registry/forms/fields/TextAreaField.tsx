import { FieldShell } from './FieldShell';
import type { TextFieldProps } from './TextField';

export function TextAreaField({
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
          <textarea
            {...control}
            {...controlProps}
            className={className}
            rows={Math.max(3, value.split('\n').length)}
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
