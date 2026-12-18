import {
  agentMeta,
  approvalMeta,
  conditionMeta,
  httpMeta,
  inputMeta,
  jevMeta,
  llmMeta,
  mapMeta,
  outputMeta,
  retrievalMeta,
  toolMeta,
  transformMeta,
} from './meta';

const junk = [undefined, null, 'text', 3, []];

describe('node summaries', () => {
  it('never throw and stay empty for config that is not an object', () => {
    for (const meta of [
      inputMeta,
      llmMeta,
      agentMeta,
      jevMeta,
      toolMeta,
      conditionMeta,
      httpMeta,
      retrievalMeta,
      transformMeta,
      approvalMeta,
      mapMeta,
      outputMeta,
    ]) {
      for (const config of junk) expect(meta.summary?.(config)).toBe('');
    }
  });

  it('input lists named fields and skips malformed ones', () => {
    expect(inputMeta.summary?.({})).toBe('');
    expect(inputMeta.summary?.({ fields: [{ name: 'a' }, null, { name: 3 }, { name: 'b' }] })).toBe(
      'a, b',
    );
  });

  it('llm needs provider and model strings', () => {
    expect(llmMeta.summary?.({ provider: 'p' })).toBe('');
    expect(llmMeta.summary?.({ provider: 'p', model: 'm' })).toBe('p · m');
  });

  it('agent needs a non-empty ref and counts tools', () => {
    expect(agentMeta.summary?.({ agentRef: 3 })).toBe('');
    expect(agentMeta.summary?.({ agentRef: '' })).toBe('');
    expect(agentMeta.summary?.({ agentRef: 'a' })).toBe('a · 0 tools');
    expect(agentMeta.summary?.({ agentRef: 'a', tools: ['x'] })).toBe('a · 1 tool');
    expect(agentMeta.summary?.({ agentRef: 'a', tools: 'x' })).toBe('a · 0 tools');
  });

  it('jev counts questions', () => {
    expect(jevMeta.summary?.({})).toBe('');
    expect(jevMeta.summary?.({ questions: [1, 2] })).toBe('2 questions');
  });

  it('single-field summaries read their field only when it is a string', () => {
    expect(toolMeta.summary?.({ tool: 1 })).toBe('');
    expect(toolMeta.summary?.({ tool: 't' })).toBe('t');
    expect(retrievalMeta.summary?.({ source: 1 })).toBe('');
    expect(retrievalMeta.summary?.({ source: 's' })).toBe('s');
    expect(approvalMeta.summary?.({ prompt: 1 })).toBe('');
    expect(approvalMeta.summary?.({ prompt: 'ok?' })).toBe('ok?');
    expect(mapMeta.summary?.({ items: 1 })).toBe('');
    expect(mapMeta.summary?.({ items: '{{a}}' })).toBe('{{a}}');
    expect(outputMeta.summary?.({ anything: 1 })).toBe('');
  });

  it('condition counts branches', () => {
    expect(conditionMeta.summary?.({})).toBe('');
    expect(conditionMeta.summary?.({ branches: [1] })).toBe('1 branch');
    expect(conditionMeta.summary?.({ branches: [1, 2] })).toBe('2 branches');
  });

  it('http needs method and url strings', () => {
    expect(httpMeta.summary?.({ method: 'GET' })).toBe('');
    expect(httpMeta.summary?.({ method: 'GET', url: 'u' })).toBe('GET u');
  });

  it('transform shows code mode, or counts fields', () => {
    expect(transformMeta.summary?.({ mode: 'code' })).toBe('code');
    expect(transformMeta.summary?.({ mode: 'fields' })).toBe('');
    expect(transformMeta.summary?.({ fields: [1] })).toBe('1 field');
    expect(transformMeta.summary?.({ fields: [1, 2] })).toBe('2 fields');
  });
});
