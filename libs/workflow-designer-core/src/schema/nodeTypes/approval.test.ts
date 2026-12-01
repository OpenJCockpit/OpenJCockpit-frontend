// @vitest-environment node
import { approvalType } from './approval';

const codes = (config: unknown) => approvalType.validate?.(config).map((i) => i.code);
const base = { prompt: 'Approve?' };

describe('approval', () => {
  it('defaultConfig parses', () => {
    expect(approvalType.configSchema.safeParse(approvalType.defaultConfig).success).toBe(true);
  });

  it('never throws on malformed config', () => {
    expect(approvalType.configSchema.safeParse({ prompt: 5 }).success).toBe(false);
  });

  it('ports: in, plus exactly two branch ports', () => {
    const ports = approvalType.ports(base);
    expect(ports.map((p) => p.id)).toEqual(['in', 'approved', 'rejected']);
    expect(ports.filter((p) => p.branch).map((p) => p.id)).toEqual(['approved', 'rejected']);
  });

  it('outputPaths', () => {
    expect(approvalType.outputPaths(base as never)).toEqual([
      { path: 'decision', type: 'string' },
      { path: 'respondedBy', type: 'string' },
      { path: 'comment', type: 'string' },
    ]);
  });

  it('templatedFields: prompt always, assignedTo only when set', () => {
    expect(approvalType.templatedFields(base as never)).toEqual([
      { path: 'prompt', value: 'Approve?' },
    ]);
    expect(approvalType.templatedFields({ ...base, assignedTo: '{{$vars.team}}' })).toEqual([
      { path: 'prompt', value: 'Approve?' },
      { path: 'assignedTo', value: '{{$vars.team}}' },
    ]);
  });

  it('approval-prompt-empty', () => {
    expect(codes({ prompt: '' })).toEqual(['approval-prompt-empty']);
    expect(codes({ prompt: '  ' })).toEqual(['approval-prompt-empty']);
    expect(codes(base)).toEqual([]);
  });

  it('approval-timeout-ms', () => {
    expect(codes({ ...base, timeoutMs: 0 })).toEqual(['approval-timeout-ms']);
    expect(codes({ ...base, timeoutMs: 1.5 })).toEqual(['approval-timeout-ms']);
    expect(codes({ ...base, timeoutMs: 1000 })).toEqual([]);
  });

  it('approval-timeout-behavior-unused', () => {
    expect(codes({ ...base, timeoutBehavior: 'reject' })).toEqual([
      'approval-timeout-behavior-unused',
    ]);
    expect(codes({ ...base, timeoutBehavior: 'reject', timeoutMs: 1000 })).toEqual([]);
  });
});
