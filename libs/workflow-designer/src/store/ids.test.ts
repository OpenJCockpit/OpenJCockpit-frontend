// @vitest-environment node
import { SLUG_PATTERN } from '@openjcockpit/workflow-designer-core';
import { nextEdgeId, nextNodeId } from './ids';

describe('ids', () => {
  it('picks the smallest unused number and fills gaps', () => {
    expect(nextNodeId('llm', [])).toBe('llm1');
    expect(nextNodeId('llm', ['llm1', 'llm2'])).toBe('llm3');
    expect(nextNodeId('llm', ['llm1', 'llm3'])).toBe('llm2');
    expect(nextNodeId('llm', ['jev1'])).toBe('llm1');
  });

  it('produces slugs', () => {
    expect(SLUG_PATTERN.test(nextNodeId('jev', ['jev1']))).toBe(true);
  });

  it('numbers edges from e1', () => {
    expect(nextEdgeId([])).toBe('e1');
    expect(nextEdgeId(['e1', 'e3'])).toBe('e2');
  });
});
