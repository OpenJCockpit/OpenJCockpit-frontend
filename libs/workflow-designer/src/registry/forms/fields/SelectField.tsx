import { FieldShell, type FieldProps } from './FieldShell';
import { useTranslation } from '@openjcockpit/i18n';

export interface SelectFieldProps extends FieldProps {
  value: string;
  options: { value: string; label: string }[];
  onChange(value: string): void;
  placeholder?: string; // label of the empty option, shown while value is ''
}

export function SelectField({
  value,
  options,
  onChange,
  placeholder,
  disabled,
  required,
  ...shell
}: SelectFieldProps) {
  const { t } = useTranslation('workflowDesigner');
  const known = options.some((o) => o.value === value);
  return (
    <FieldShell {...shell} required={required}>
      {(control) => (
        <select
          {...control}
          value={value}
          disabled={disabled}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        >
          {!known && value === '' && <option value="">{placeholder ?? ''}</option>}
          {!known && value !== '' && (
            <option value={value}>{t('forms.unknownRef', { id: value })}</option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
