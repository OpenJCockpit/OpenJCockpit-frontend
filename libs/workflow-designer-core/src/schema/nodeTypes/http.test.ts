// @vitest-environment node
import { httpType } from './http';

const codes = (config: unknown) => httpType.validate?.(config).map((i) => i.code);

describe('http', () => {
  it('defaultConfig parses', () => {
    expect(httpType.configSchema.safeParse(httpType.defaultConfig).success).toBe(true);
  });

  it('never throws on malformed config', () => {
    expect(httpType.configSchema.safeParse({ method: 'nope' }).success).toBe(false);
  });

  it('ports are fixed', () => {
    expect(httpType.ports(httpType.defaultConfig as never).map((p) => p.id)).toEqual(['in', 'out']);
  });

  it('outputPaths', () => {
    expect(httpType.outputPaths(httpType.defaultConfig as never)).toEqual([
      { path: 'status', type: 'number' },
      { path: 'headers' },
      { path: 'body' },
    ]);
  });

  it('templatedFields covers url, headers, and body only when non-empty', () => {
    const base = {
      method: 'POST',
      url: '{{$vars.api_base}}',
      headers: { Accept: 'json' },
      body: '',
      auth: { type: 'none' },
    };
    expect(httpType.templatedFields(base as never)).toEqual([
      { path: 'url', value: '{{$vars.api_base}}' },
      { path: 'headers.Accept', value: 'json' },
    ]);
    expect(httpType.templatedFields({ ...base, body: '{{x}}' })).toEqual([
      { path: 'url', value: '{{$vars.api_base}}' },
      { path: 'headers.Accept', value: 'json' },
      { path: 'body', value: '{{x}}' },
    ]);
  });

  const base = { method: 'GET', url: 'https://x', headers: {}, body: '', auth: { type: 'none' } };

  it('http-url-empty', () => {
    expect(codes({ ...base, url: '' })).toEqual(['http-url-empty']);
    expect(codes({ ...base, url: '  ' })).toEqual(['http-url-empty']);
    expect(codes(base)).toEqual([]);
  });

  it('http-body-ignored fires only for GET/DELETE with a body', () => {
    expect(codes({ ...base, method: 'GET', body: 'x' })).toEqual(['http-body-ignored']);
    expect(codes({ ...base, method: 'DELETE', body: 'x' })).toEqual(['http-body-ignored']);
    expect(codes({ ...base, method: 'POST', body: 'x' })).toEqual([]);
  });

  it('http-auth-ref-empty', () => {
    expect(codes({ ...base, auth: { type: 'bearer', tokenRef: '' } })).toEqual([
      'http-auth-ref-empty',
    ]);
    expect(codes({ ...base, auth: { type: 'bearer', tokenRef: 't' } })).toEqual([]);
    expect(codes({ ...base, auth: { type: 'basic', usernameRef: '', passwordRef: '' } })).toEqual([
      'http-auth-ref-empty',
      'http-auth-ref-empty',
    ]);
    expect(codes({ ...base, auth: { type: 'basic', usernameRef: 'u', passwordRef: 'p' } })).toEqual(
      [],
    );
  });

  it('http-timeout', () => {
    expect(codes({ ...base, timeoutMs: 0 })).toEqual(['http-timeout']);
    expect(codes({ ...base, timeoutMs: 1.5 })).toEqual(['http-timeout']);
    expect(codes({ ...base, timeoutMs: -1 })).toEqual(['http-timeout']);
    expect(codes({ ...base, timeoutMs: 100 })).toEqual([]);
  });

  it('http-header-literal-secret fires only for a secret-shaped header with a literal value', () => {
    expect(codes({ ...base, headers: { Authorization: 'Bearer abc123' } })).toEqual([
      'http-header-literal-secret',
    ]);
    expect(codes({ ...base, headers: { 'X-Api-Key': 'abc123' } })).toEqual([
      'http-header-literal-secret',
    ]);
    expect(codes({ ...base, headers: { Authorization: '{{$vars.token}}' } })).toEqual([]);
    expect(codes({ ...base, headers: { Accept: 'application/json' } })).toEqual([]);
    expect(codes({ ...base, headers: { Authorization: '' } })).toEqual([]);
  });
});
