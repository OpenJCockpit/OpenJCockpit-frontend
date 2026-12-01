import { defineForm } from './defineForm';
import { KeyValueField, NumberField, SelectField, TemplatedInput, TextField } from './fields';
import type { ConfigFormProps } from '../types';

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
const AUTH_TYPES = [
  { value: 'none', label: 'None' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'basic', label: 'Basic' },
];

function HttpFormImpl({ config, issues, onChange }: ConfigFormProps<HttpConfig>) {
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
        label="Method"
        path="method"
        issues={issues}
        value={config.method}
        options={METHODS}
        onChange={(method) => onChange({ method: method as HttpConfig['method'] })}
      />
      <TemplatedInput
        label="URL"
        path="url"
        issues={issues}
        value={config.url}
        onChange={(url) => onChange({ url })}
      />
      <KeyValueField
        label="Headers"
        path="headers"
        issues={issues}
        value={config.headers}
        onChange={(headers) => onChange({ headers })}
      />
      <TemplatedInput
        multiline
        label="Body"
        path="body"
        issues={issues}
        value={config.body}
        onChange={(body) => onChange({ body })}
      />
      <SelectField
        label="Auth"
        path="auth.type"
        issues={issues}
        value={auth.type}
        options={AUTH_TYPES}
        onChange={changeAuthType}
      />
      {auth.type === 'bearer' && (
        <TextField
          label="Token ref"
          path="auth.tokenRef"
          issues={issues}
          hint="A secret name, resolved by the consumer's secret store. Never a literal value."
          value={auth.tokenRef}
          onChange={(tokenRef) => onChange({ auth: { type: 'bearer', tokenRef } })}
        />
      )}
      {auth.type === 'basic' && (
        <>
          <TextField
            label="Username ref"
            path="auth.usernameRef"
            issues={issues}
            value={auth.usernameRef}
            onChange={(usernameRef) =>
              onChange({ auth: { type: 'basic', usernameRef, passwordRef: auth.passwordRef } })
            }
          />
          <TextField
            label="Password ref"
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
        label="Timeout (ms)"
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
