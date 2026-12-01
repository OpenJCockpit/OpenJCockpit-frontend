// @vitest-environment node
import { retrievalType } from './retrieval';

const codes = (config: unknown) => retrievalType.validate?.(config).map((i) => i.code);
const base = { source: 'knowledge_base', query: '{{input1.ticket}}', topK: 5 };

describe('retrieval', () => {
  it('defaultConfig parses', () => {
    expect(retrievalType.configSchema.safeParse(retrievalType.defaultConfig).success).toBe(true);
  });

  it('never throws on malformed config', () => {
    expect(retrievalType.configSchema.safeParse({ topK: 'nope' }).success).toBe(false);
  });

  it('ports', () => {
    expect(retrievalType.ports(base as never).map((p) => p.id)).toEqual(['in', 'out']);
  });

  it('outputPaths: results only, untyped', () => {
    expect(retrievalType.outputPaths(base as never)).toEqual([{ path: 'results' }]);
  });

  it('templatedFields: query and each filter', () => {
    expect(retrievalType.templatedFields(base as never)).toEqual([
      { path: 'query', value: '{{input1.ticket}}' },
    ]);
    expect(retrievalType.templatedFields({ ...base, filters: { team: '{{$vars.team}}' } })).toEqual(
      [
        { path: 'query', value: '{{input1.ticket}}' },
        { path: 'filters.team', value: '{{$vars.team}}' },
      ],
    );
  });

  it('retrieval-top-k', () => {
    expect(codes({ ...base, topK: 0 })).toEqual(['retrieval-top-k']);
    expect(codes({ ...base, topK: 1.5 })).toEqual(['retrieval-top-k']);
    expect(codes(base)).toEqual([]);
  });

  it('retrieval-min-score', () => {
    expect(codes({ ...base, minScore: -0.1 })).toEqual(['retrieval-min-score']);
    expect(codes({ ...base, minScore: 1.1 })).toEqual(['retrieval-min-score']);
    expect(codes({ ...base, minScore: 0.5 })).toEqual([]);
  });

  it('retrieval-unknown-source', () => {
    expect(codes({ ...base, source: 'nope' })).toEqual(['retrieval-unknown-source']);
    expect(codes(base)).toEqual([]);
  });
});
