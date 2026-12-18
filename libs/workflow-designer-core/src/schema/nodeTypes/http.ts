import { z } from 'zod';

import { defineNodeType, IN_PORT, OUT_PORT, type NodeIssue, type TemplatedField } from './types';

const authSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('bearer'), tokenRef: z.string() }),
  z.object({ type: z.literal('basic'), usernameRef: z.string(), passwordRef: z.string() }),
]);

const configSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  url: z.string(), // templated
  headers: z.record(z.string(), z.string()), // each value templated
  body: z.string(), // templated, optional (meaningful for non-GET/DELETE)
  auth: authSchema,
  timeoutMs: z.number().optional(),
});

// A likely hard-coded credential: a secret-shaped header holding a non-templated literal value.
const SECRET_HEADER = /^(authorization|api-key|x-api-key)$/i;

export const httpType = defineNodeType({
  type: 'http',
  label: 'HTTP',
  configSchema,
  defaultConfig: {
    method: 'GET',
    url: '',
    headers: {},
    body: '',
    auth: { type: 'none' },
  },
  ports: () => [IN_PORT, OUT_PORT],
  templatedFields(config) {
    const fields: TemplatedField[] = [{ path: 'url', value: config.url }];
    for (const [key, value] of Object.entries(config.headers)) {
      fields.push({ path: `headers.${key}`, value });
    }
    if (config.body !== '') fields.push({ path: 'body', value: config.body });
    return fields;
  },
  // headers/body: arbitrary response shape, same reasoning as tool.result.
  outputPaths: () => [{ path: 'status', type: 'number' }, { path: 'headers' }, { path: 'body' }],
  validate(config) {
    const issues: NodeIssue[] = [];
    if (config.url.trim() === '') {
      issues.push({ code: 'http-url-empty', message: 'url must not be empty.', path: 'url' });
    }
    if ((config.method === 'GET' || config.method === 'DELETE') && config.body !== '') {
      issues.push({
        code: 'http-body-ignored',
        message: `body is ignored for ${config.method} requests.`,
        params: { method: config.method },
        path: 'body',
        level: 'warning',
      });
    }
    if (config.auth.type === 'bearer' && config.auth.tokenRef.trim() === '') {
      issues.push({
        code: 'http-auth-ref-empty',
        message: 'tokenRef must not be empty.',
        params: { field: 'tokenRef' },
        path: 'auth.tokenRef',
      });
    }
    if (config.auth.type === 'basic') {
      if (config.auth.usernameRef.trim() === '') {
        issues.push({
          code: 'http-auth-ref-empty',
          message: 'usernameRef must not be empty.',
          params: { field: 'usernameRef' },
          path: 'auth.usernameRef',
        });
      }
      if (config.auth.passwordRef.trim() === '') {
        issues.push({
          code: 'http-auth-ref-empty',
          message: 'passwordRef must not be empty.',
          params: { field: 'passwordRef' },
          path: 'auth.passwordRef',
        });
      }
    }
    if (
      config.timeoutMs !== undefined &&
      !(Number.isInteger(config.timeoutMs) && config.timeoutMs > 0)
    ) {
      issues.push({
        code: 'http-timeout',
        message: 'timeoutMs must be a positive integer.',
        path: 'timeoutMs',
      });
    }
    for (const [key, value] of Object.entries(config.headers)) {
      if (SECRET_HEADER.test(key) && value !== '' && !value.includes('{{')) {
        issues.push({
          code: 'http-header-literal-secret',
          message: `Header "${key}" holds a literal value, not a reference. This may be a hard-coded credential.`,
          params: { key },
          path: `headers.${key}`,
          level: 'warning',
        });
      }
    }
    return issues;
  },
});
