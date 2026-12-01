// @vitest-environment node
import { LATEST_SCHEMA_VERSION } from '@openjcockpit/workflow-designer-core';
import { exportFilename, parseWorkflowJson, serializeWorkflow } from './serialize';
import { fixtureDefinition } from './testUtils';

describe('serializeWorkflow', () => {
  it('ends in a newline and is stable', () => {
    const def = fixtureDefinition();
    const text = serializeWorkflow(def);
    expect(text.endsWith('\n')).toBe(true);
    expect(serializeWorkflow(def)).toBe(text);
  });

  it('round-trips the fixture', () => {
    const def = fixtureDefinition();
    const result = parseWorkflowJson(serializeWorkflow(def));
    expect(result.ok && result.workflow).toEqual(def);
  });
});

describe('parseWorkflowJson', () => {
  const kindOf = (text: string) => {
    const r = parseWorkflowJson(text);
    return r.ok ? 'ok' : r.error.kind;
  };

  it.each([
    ['invalid JSON', '{nope', 'json'],
    ['too large', ' '.repeat(5 * 1024 * 1024 + 1), 'too-large'],
    ['an array', '[]', 'not-object'],
    ['null', 'null', 'not-object'],
    [
      'a newer version',
      JSON.stringify({ schemaVersion: LATEST_SCHEMA_VERSION + 1 }),
      'newer-version',
    ],
  ])('%s', (_label, text, kind) => {
    expect(kindOf(text)).toBe(kind);
  });

  it('reports a path for a missing name', () => {
    const noName: Record<string, unknown> = { ...fixtureDefinition() };
    delete noName.name;
    const r = parseWorkflowJson(JSON.stringify(noName));
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.kind === 'invalid') {
      expect(r.error.issues.some((i) => i.path === 'name')).toBe(true);
    } else throw new Error('expected invalid');
  });
});

describe('exportFilename', () => {
  it.each([
    ['Support ticket triage', 'support-ticket-triage.workflow.json'],
    ['  --Hello, World!!  ', 'hello-world.workflow.json'],
    ['日本語', 'workflow.workflow.json'],
    ['', 'workflow.workflow.json'],
    ['a'.repeat(100), `${'a'.repeat(60)}.workflow.json`],
  ])('%j', (name, expected) => {
    expect(exportFilename(name)).toBe(expected);
  });
});
