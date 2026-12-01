import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { summarizeIssues } from './issueSummary';

const e = (message: string): ValidationIssue => ({ level: 'error', code: 'x', message });
const w = (message: string): ValidationIssue => ({ level: 'warning', code: 'x', message });

describe('summarizeIssues', () => {
  it('is undefined without issues', () => {
    expect(summarizeIssues([])).toBeUndefined();
  });

  it('counts errors when there are any', () => {
    expect(summarizeIssues([w('a'), e('b'), w('c'), e('d')])).toMatchObject({
      errors: 2,
      warnings: 2,
      level: 'error',
      count: 2,
      label: '2 errors, 2 warnings',
    });
  });

  it('counts warnings when there are only warnings', () => {
    expect(summarizeIssues([w('a'), w('b'), w('c')])).toMatchObject({
      level: 'warning',
      count: 3,
      label: '3 warnings',
    });
  });

  it('uses singular labels', () => {
    expect(summarizeIssues([e('a')])?.label).toBe('1 error');
    expect(summarizeIssues([e('a'), w('b')])?.label).toBe('1 error, 1 warning');
  });

  it('lists errors first, at most five', () => {
    const top = summarizeIssues([
      w('w1'),
      w('w2'),
      e('e1'),
      w('w3'),
      e('e2'),
      w('w4'),
      w('w5'),
    ])!.top;
    expect(top.map((i) => i.message)).toEqual(['e1', 'e2', 'w1', 'w2', 'w3']);
  });
});
