// @vitest-environment node
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { issuesAt } from './issuesAt';

const issue = (message: string, path?: string): ValidationIssue => ({
  level: 'error',
  code: 'x',
  message,
  path,
});

describe('issuesAt', () => {
  const issues = [
    issue('a', 'questions[0].id'),
    issue('b', 'questions'),
    issue('c'),
    issue('d', 'questions[0].id'),
  ];

  it('matches the path exactly, in order', () => {
    expect(issuesAt(issues, 'questions[0].id').map((i) => i.message)).toEqual(['a', 'd']);
  });

  it('does not match prefixes or partial paths', () => {
    expect(issuesAt(issues, 'questions').map((i) => i.message)).toEqual(['b']);
    expect(issuesAt(issues, 'questions[0]')).toEqual([]);
  });

  it('never returns issues without a path', () => {
    expect(issuesAt(issues, '')).toEqual([]);
  });
});
