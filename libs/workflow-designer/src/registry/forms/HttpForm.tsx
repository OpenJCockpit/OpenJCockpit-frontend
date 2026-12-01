import { defineForm } from './defineForm';
import { KeyValueField, NumberField, SelectField, TemplatedInput, TextField } from './fields';
import type { ConfigFormProps } from '../types';
import { useTranslation } from '@openjcockpit/i18n';

type Auth =
  | { type: 'none' }
  | { type: 'bearer'; tokenRef: string }
  | { type: 'basic'; usernameRef: string; passwordRef: string };

type HttpConfig = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers: Record<string, string>;
  body: string;
  auth: Auth;
  timeoutMs?: number;
};

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ value: m, label: m }));
function HttpFormImpl({ config, issues, onChange }: ConfigFormProps<HttpConfig>) {
  const { t } = useTranslation('workflowDesigner');
  const authTypes = [
    { value: 'none', label: t('hiddenForms.none') },
    { value: 'bearer', label: t('hiddenForms.bearerToken') },
    { value: 'basic', label: t('hiddenForms.basic') },
  ];
  const auth = config.auth; // a local const so its narrowed type sticks inside the closures below
  const changeAuthType = (type: string) => {
    if (type === 'bearer') onChange({ auth: { type: 'bearer', tokenRef: '' } });
    else if (type === 'basic') {
      onChange({ auth: { type: 'basic', usernameRef: '', passwordRef: '' } });
    } else onChange({ auth: { type: 'none' } });
  };

  return (
    <>
      <SelectField
        label={t('hiddenForms.method')}
        path="method"
        issues={issues}
        value={config.method}
        options={METHODS}
        onChange={(method) => onChange({ method: method as HttpConfig['method'] })}
      />
      <TemplatedInput
        label={t('hiddenForms.url')}
        path="url"
        issues={issues}
        value={config.url}
        onChange={(url) => onChange({ url })}
      />
      <KeyValueField
        label={t('hiddenForms.headers')}
        path="headers"
        issues={issues}
        value={config.headers}
        onChange={(headers) => onChange({ headers })}
      />
      <TemplatedInput
        multiline
        label={t('hiddenForms.body')}
        path="body"
        issues={issues}
        value={config.body}
        onChange={(body) => onChange({ body })}
      />
      <SelectField
        label={t('hiddenForms.auth')}
        path="auth.type"
        issues={issues}
        value={auth.type}
        options={authTypes}
        onChange={changeAuthType}
      />
      {auth.type === 'bearer' && (
        <TextField
          label={t('hiddenForms.tokenRef')}
          path="auth.tokenRef"
          issues={issues}
          hint={t('hiddenForms.secretHint')}
          value={auth.tokenRef}
          onChange={(tokenRef) => onChange({ auth: { type: 'bearer', tokenRef } })}
        />
      )}
      {auth.type === 'basic' && (
        <>
          <TextField
            label={t('hiddenForms.usernameRef')}
            path="auth.usernameRef"
            issues={issues}
            value={auth.usernameRef}
            onChange={(usernameRef) =>
              onChange({ auth: { type: 'basic', usernameRef, passwordRef: auth.passwordRef } })
            }
          />
          <TextField
            label={t('hiddenForms.passwordRef')}
            path="auth.passwordRef"
            issues={issues}
            value={auth.passwordRef}
            onChange={(passwordRef) =>
              onChange({ auth: { type: 'basic', usernameRef: auth.usernameRef, passwordRef } })
            }
          />
        </>
      )}
      <NumberField
        label={t('hiddenForms.timeoutMs')}
        path="timeoutMs"
        issues={issues}
        integer
        min={1}
        value={config.timeoutMs}
        onChange={(timeoutMs) => onChange({ timeoutMs })}
      />
    </>
  );
}

export const HttpForm = defineForm<HttpConfig>(HttpFormImpl);
