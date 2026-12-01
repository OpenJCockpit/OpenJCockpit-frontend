import { connectionMessage, issueMessage } from './messages';

type T = Parameters<typeof issueMessage>[0];

/** Echoes key and options so the test can see what was asked for. */
const t = ((key: string, options: Record<string, unknown>) =>
  JSON.stringify({ key, ...options })) as unknown as T;

describe('issueMessage', () => {
  it('passes params, uses a string kind as context and falls back to the English message', () => {
    const out = JSON.parse(
      issueMessage(t, {
        level: 'error',
        code: 'x.y',
        message: 'English',
        params: { kind: 'input', n: 2 },
      } as never),
    );
    expect(out).toEqual({
      key: 'issues.x.y',
      kind: 'input',
      n: 2,
      context: 'input',
      defaultValue: 'English',
    });
  });

  it('has no context without params or with a non-string kind', () => {
    const bare = JSON.parse(issueMessage(t, { level: 'error', code: 'a', message: 'M' } as never));
    expect(bare).toEqual({ key: 'issues.a', defaultValue: 'M' });
    const odd = JSON.parse(
      issueMessage(t, { level: 'error', code: 'a', message: 'M', params: { kind: 3 } } as never),
    );
    expect(odd.context).toBeUndefined();
  });
});

describe('connectionMessage', () => {
  it('keys by reason with its params as context', () => {
    expect(
      JSON.parse(
        connectionMessage(t, { reason: 'self', message: 'No', params: { kind: 'annotation' } }),
      ),
    ).toEqual({
      key: 'connection.self',
      kind: 'annotation',
      context: 'annotation',
      defaultValue: 'No',
    });
  });

  it('falls back to "unknown" and an empty message', () => {
    expect(JSON.parse(connectionMessage(t, {}))).toEqual({
      key: 'connection.unknown',
      defaultValue: '',
    });
  });
});
