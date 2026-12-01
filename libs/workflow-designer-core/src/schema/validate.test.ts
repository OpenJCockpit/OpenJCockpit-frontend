// @vitest-environment node
import { z } from 'zod';

import { builtInNodeTypes } from './nodeTypes';
import fixture from './fixtures/triage.workflow.json';
import { validateWorkflow, type ValidationIssue } from './validate';
import { WorkflowSchema, type Workflow } from './workflow';

type Doc = Record<string, unknown>;

/** input1 → output1, valid and clean. */
function base(): Workflow {
  return WorkflowSchema.parse({
    schemaVersion: 2,
    id: 'wf',
    name: 'test',
    nodes: [
      { id: 'input1', type: 'input', config: { fields: [{ name: 'x', type: 'string' }] } },
      { id: 'output1', type: 'output', config: { value: 'done' } },
    ],
    edges: [{ id: 'e1', source: { node: 'input1' }, target: { node: 'output1' } }],
  });
}

const llm = (id: string, prompt = 'p', extra: Doc = {}) => ({
  id,
  type: 'llm',
  config: { provider: 'p', model: 'm', prompt, ...extra },
});
const edge = (id: string, s: string, t: string, sp?: string, tp?: string) => ({
  id,
  source: { node: s, ...(sp && { port: sp }) },
  target: { node: t, ...(tp && { port: tp }) },
});

/** Base workflow with extra nodes and edges appended. */
function build(nodes: Doc[] = [], edges: Doc[] = [], patch: Doc = {}): Workflow {
  const wf = base();
  return WorkflowSchema.parse({
    ...wf,
    nodes: [...wf.nodes, ...nodes],
    edges: [...wf.edges, ...edges],
    ...patch,
  });
}

const find = (issues: ValidationIssue[], code: string) => issues.filter((i) => i.code === code);
const errors = (issues: ValidationIssue[]) => issues.filter((i) => i.level === 'error');

describe('validateWorkflow', () => {
  it('reports no issues for the base workflow or the fixture', () => {
    expect(validateWorkflow(base())).toEqual([]);
    expect(validateWorkflow(WorkflowSchema.parse(structuredClone(fixture)))).toEqual([]);
  });

  describe('variables', () => {
    const withVariables = (variables: unknown[]) => WorkflowSchema.parse({ ...base(), variables });

    it('variable.duplicate', () => {
      const issues = validateWorkflow(
        withVariables([
          { name: 'a', type: 'string' },
          { name: 'a', type: 'number' },
        ]),
      );
      expect(find(issues, 'variable.duplicate')).toMatchObject([{ level: 'error' }]);
    });

    it.each([
      ['string', 5],
      ['number', '5'],
      ['boolean', 'yes'],
    ])('variable.default-type: %s does not accept %j', (type, value) => {
      const issues = validateWorkflow(withVariables([{ name: 'a', type, default: value }]));
      expect(find(issues, 'variable.default-type')).toHaveLength(1);
    });

    it('accepts matching defaults, no default, and anything for json', () => {
      const issues = validateWorkflow(
        withVariables([
          { name: 'a', type: 'string', default: 'x' },
          { name: 'b', type: 'number', default: 0 },
          { name: 'c', type: 'boolean', default: false },
          { name: 'd', type: 'json', default: { k: [1] } },
          { name: 'e', type: 'number' },
        ]),
      );
      expect(find(issues, 'variable.default-type')).toEqual([]);
    });

    describe('variable.unused', () => {
      it('a declared variable referenced nowhere warns', () => {
        const issues = validateWorkflow(withVariables([{ name: 'team', type: 'string' }]));
        expect(find(issues, 'variable.unused')).toMatchObject([{ level: 'warning' }]);
      });

      it.each(['llm.prompt', 'condition.when'])(
        'referenced once via {{$vars.name}} in %s: no warning',
        (field) => {
          const wf =
            field === 'llm.prompt'
              ? build([llm('llm1', '{{$vars.team}}')], [edge('e2', 'input1', 'llm1')])
              : build(
                  [
                    {
                      id: 'cond1',
                      type: 'condition',
                      config: {
                        branches: [
                          { id: 'yes', when: '{{$vars.team}} == x' },
                          { id: 'no', else: true },
                        ],
                      },
                    },
                  ],
                  [
                    edge('e2', 'input1', 'cond1'),
                    edge('e3', 'cond1', 'output1', 'yes'),
                    edge('e4', 'cond1', 'output1', 'no'),
                  ],
                );
          wf.variables = [{ name: 'team', type: 'string' }];
          expect(find(validateWorkflow(wf), 'variable.unused')).toEqual([]);
        },
      );

      it('referenced only via an unknown {{$vars.missing}}: the declared variable still warns, independently of ref.unknown-variable', () => {
        const wf = build([llm('llm1', '{{$vars.missing}}')], [edge('e2', 'input1', 'llm1')]);
        wf.variables = [{ name: 'team', type: 'string' }];
        const issues = validateWorkflow(wf);
        expect(find(issues, 'variable.unused')).toMatchObject([{ level: 'warning' }]);
        expect(find(issues, 'ref.unknown-variable')).toMatchObject([{ level: 'error' }]);
      });
    });
  });

  describe('nodes', () => {
    it('node.id-duplicate', () => {
      const issues = validateWorkflow(
        build([{ id: 'output1', type: 'output', config: { value: '' } }]),
      );
      expect(find(issues, 'node.id-duplicate')).toMatchObject([
        { level: 'error', nodeId: 'output1' },
      ]);
    });

    it('node.type-unknown is a warning and skips port checks on its edges', () => {
      const wf = build(
        [{ id: 'mystery', type: 'mystery', config: { a: 1 } }],
        [
          edge('e2', 'input1', 'mystery', undefined, 'weird'),
          edge('e3', 'mystery', 'output1', 'other'),
        ],
      );
      const issues = validateWorkflow(wf);
      expect(find(issues, 'node.type-unknown')).toMatchObject([
        { level: 'warning', nodeId: 'mystery' },
      ]);
      expect(find(issues, 'edge.port-missing')).toEqual([]);
      expect(errors(issues)).toEqual([]);
    });

    it('node.config-invalid, one issue per zod issue with a path', () => {
      const issues = validateWorkflow(
        build(
          [{ id: 'llm1', type: 'llm', config: { provider: 1, model: 'm' } }],
          [edge('e2', 'input1', 'llm1')],
        ),
      );
      const bad = find(issues, 'node.config-invalid');
      expect(bad.map((i) => i.path).sort()).toEqual(['prompt', 'provider']);
      expect(bad.every((i) => i.level === 'error' && i.nodeId === 'llm1')).toBe(true);
    });

    it('node.<code> for a definition rule with its own code', () => {
      const issues = validateWorkflow(
        build([llm('llm1', 'p', { temperature: 5 })], [edge('e2', 'input1', 'llm1')]),
      );
      expect(find(issues, 'node.llm-temperature')).toMatchObject([
        { level: 'error', nodeId: 'llm1', path: 'temperature' },
      ]);
    });
  });

  describe('edges', () => {
    it('edge.id-duplicate', () => {
      const issues = validateWorkflow(build([llm('llm1')], [edge('e1', 'input1', 'llm1')]));
      expect(find(issues, 'edge.id-duplicate')).toMatchObject([{ level: 'error', edgeId: 'e1' }]);
    });

    it('edge.node-missing', () => {
      const issues = validateWorkflow(build([], [edge('e2', 'ghost', 'output1')]));
      expect(find(issues, 'edge.node-missing')).toMatchObject([{ level: 'error', edgeId: 'e2' }]);
    });

    it('edge.port-missing', () => {
      const issues = validateWorkflow(build([], [edge('e2', 'input1', 'output1', 'nope')]));
      expect(find(issues, 'edge.port-missing')).toMatchObject([
        { level: 'error', edgeId: 'e2', nodeId: 'input1' },
      ]);
    });

    it('edge.port-missing when a node lacks the default port', () => {
      // `input` has no `in`, `output` has no `out`.
      const issues = validateWorkflow(build([], [edge('e2', 'output1', 'input1')]));
      expect(
        find(issues, 'edge.port-missing')
          .map((i) => i.nodeId)
          .sort(),
      ).toEqual(['input1', 'output1']);
    });

    it('edge.port-direction', () => {
      const issues = validateWorkflow(
        build([llm('llm1')], [edge('e2', 'input1', 'llm1', undefined, 'out')]),
      );
      expect(find(issues, 'edge.port-direction')).toMatchObject([
        { level: 'error', edgeId: 'e2', nodeId: 'llm1' },
      ]);
    });

    it('edge.self-loop', () => {
      const issues = validateWorkflow(
        build([llm('llm1')], [edge('e2', 'input1', 'llm1'), edge('e3', 'llm1', 'llm1')]),
      );
      expect(find(issues, 'edge.self-loop')).toMatchObject([{ level: 'error', edgeId: 'e3' }]);
      expect(find(issues, 'graph.cycle-no-limit')).toEqual([]); // self-loops aren't cycles, they're already errors
    });

    it('edge.duplicate, also when one side spells out the default port', () => {
      const issues = validateWorkflow(build([], [edge('e2', 'input1', 'output1', 'out', 'in')]));
      expect(find(issues, 'edge.duplicate')).toMatchObject([{ level: 'error', edgeId: 'e2' }]);
    });
  });

  describe('graph', () => {
    it('graph.no-input and graph.no-output', () => {
      const wf = WorkflowSchema.parse({
        schemaVersion: 2,
        id: 'x',
        name: 'x',
        nodes: [llm('a')],
        edges: [],
      });
      const issues = validateWorkflow(wf);
      expect(find(issues, 'graph.no-input')).toMatchObject([{ level: 'error' }]);
      expect(find(issues, 'graph.no-output')).toMatchObject([{ level: 'error' }]);
      expect(find(issues, 'graph.unreachable')).toEqual([]); // no input to be unreachable from
    });

    it('graph.unreachable', () => {
      const issues = validateWorkflow(
        build([{ id: 'orphan', type: 'output', config: { value: '' } }]),
      );
      expect(find(issues, 'graph.unreachable')).toMatchObject([
        { level: 'warning', nodeId: 'orphan' },
      ]);
    });

    it('graph.dead-end', () => {
      const issues = validateWorkflow(build([llm('llm1')], [edge('e2', 'input1', 'llm1')]));
      expect(find(issues, 'graph.dead-end')).toMatchObject([{ level: 'warning', nodeId: 'llm1' }]);
    });

    const loop = (extra: Doc = {}) =>
      build(
        [
          llm('llm1'),
          {
            id: 'cond1',
            type: 'condition',
            config: {
              branches: [
                { id: 'again', when: '1 == 1' },
                { id: 'done', else: true },
              ],
            },
          },
        ],
        [
          edge('e2', 'input1', 'llm1'),
          edge('e3', 'llm1', 'cond1'),
          edge('e4', 'cond1', 'llm1', 'again'),
          edge('e5', 'cond1', 'output1', 'done'),
        ],
        extra,
      );

    it('a cycle is valid but warns without maxIterations', () => {
      const issues = validateWorkflow(loop());
      expect(errors(issues)).toEqual([]);
      expect(find(issues, 'graph.cycle-no-limit')).toMatchObject([{ level: 'warning' }]);
    });

    it('no cycle warning when maxIterations is set', () => {
      expect(validateWorkflow(loop({ settings: { maxIterations: 5 } }))).toEqual([]);
    });

    describe('graph.dead-branch', () => {
      it('a condition with one wired and one unwired branch: exactly one issue, naming the unwired branch', () => {
        const wf = build(
          [
            {
              id: 'cond1',
              type: 'condition',
              config: {
                branches: [
                  { id: 'yes', when: '1 == 1' },
                  { id: 'no', else: true },
                ],
              },
            },
          ],
          [edge('e2', 'input1', 'cond1'), edge('e3', 'cond1', 'output1', 'yes')],
        );
        const issues = find(validateWorkflow(wf), 'graph.dead-branch');
        expect(issues).toMatchObject([{ level: 'warning', nodeId: 'cond1' }]);
        expect(issues[0]!.message).toContain('no');
      });

      it('an approval with both branches wired: none', () => {
        const wf = build(
          [{ id: 'a1', type: 'approval', config: { prompt: 'ok?' } }],
          [
            edge('e2', 'input1', 'a1'),
            edge('e3', 'a1', 'output1', 'approved'),
            edge('e4', 'a1', 'output1', 'rejected'),
          ],
        );
        expect(find(validateWorkflow(wf), 'graph.dead-branch')).toEqual([]);
      });

      it('a jev choice question with one option wired: one issue per unwired option', () => {
        const wf = build(
          [
            {
              id: 'jev1',
              type: 'jev',
              config: {
                model: 'jev-latest',
                state: 's',
                questions: [
                  {
                    id: 'q1',
                    type: 'choice',
                    instructions: 'i',
                    criteria: {
                      options: [
                        { id: 'a', label: 'A' },
                        { id: 'b', label: 'B' },
                        { id: 'c', label: 'C' },
                      ],
                    },
                  },
                ],
              },
            },
          ],
          [edge('e2', 'input1', 'jev1'), edge('e3', 'jev1', 'output1', 'q1.a')],
        );
        expect(find(validateWorkflow(wf), 'graph.dead-branch')).toMatchObject([
          { level: 'warning', nodeId: 'jev1' },
          { level: 'warning', nodeId: 'jev1' },
        ]);
      });

      it('does not fire for non-branch ports, e.g. map item/done', () => {
        const wf = build(
          [
            {
              id: 'map1',
              type: 'map',
              config: { items: '{{input1.x}}', concurrency: 'sequential' },
            },
            llm('llm1'),
          ],
          [
            edge('e2', 'input1', 'map1'),
            edge('e3', 'map1', 'llm1', 'item'),
            edge('e4', 'llm1', 'map1', undefined, 'next'),
          ],
        );
        // map1's `done` port is unwired, but it isn't a branch port: dead-end/map-unclosed cover it, not dead-branch.
        expect(find(validateWorkflow(wf), 'graph.dead-branch')).toEqual([]);
      });
    });

    describe('graph.cycle-no-exit', () => {
      it('a two-node cycle with no edge leaving it: both nodes get the issue, message lists both ids', () => {
        const wf = build(
          [llm('a'), llm('b')],
          [edge('e2', 'input1', 'a'), edge('e3', 'a', 'b'), edge('e4', 'b', 'a')],
        );
        const issues = find(validateWorkflow(wf), 'graph.cycle-no-exit');
        expect(issues.map((i) => i.nodeId).sort()).toEqual(['a', 'b']);
        expect(issues.every((i) => i.level === 'warning')).toBe(true);
        for (const i of issues) {
          expect(i.message).toContain('a');
          expect(i.message).toContain('b');
        }
      });

      it('the same cycle with one added edge leaving it to a third node: no issue', () => {
        const wf = build(
          [llm('a'), llm('b')],
          [
            edge('e2', 'input1', 'a'),
            edge('e3', 'a', 'b'),
            edge('e4', 'b', 'a'),
            edge('e5', 'b', 'output1'),
          ],
        );
        expect(find(validateWorkflow(wf), 'graph.cycle-no-exit')).toEqual([]);
      });

      it("a map node's normal loop (item→body→next, done→downstream): no issue", () => {
        const wf = build(
          [
            {
              id: 'map1',
              type: 'map',
              config: { items: '{{input1.x}}', concurrency: 'sequential' },
            },
            llm('llm1'),
          ],
          [
            edge('e2', 'input1', 'map1'),
            edge('e3', 'map1', 'llm1', 'item'),
            edge('e4', 'llm1', 'map1', undefined, 'next'),
            edge('e5', 'map1', 'output1', 'done'),
          ],
        );
        expect(find(validateWorkflow(wf), 'graph.cycle-no-exit')).toEqual([]);
      });

      it('coexists with graph.cycle-no-limit when both apply', () => {
        const wf = build(
          [llm('a'), llm('b')],
          [edge('e2', 'input1', 'a'), edge('e3', 'a', 'b'), edge('e4', 'b', 'a')],
        );
        const issues = validateWorkflow(wf);
        expect(find(issues, 'graph.cycle-no-exit').length).toBeGreaterThan(0);
        expect(find(issues, 'graph.cycle-no-limit')).toMatchObject([{ level: 'warning' }]);
      });
    });

    it('map-unclosed fires when nothing targets the next port, and clears once wired', () => {
      // The loop body is an ordinary node (llm1) wired item → llm1 → next, per the "a loop is a cycle" rule.
      const withMap = (edges: Doc[]) =>
        build(
          [
            {
              id: 'map1',
              type: 'map',
              config: { items: '{{input1.x}}', concurrency: 'sequential' },
            },
            llm('llm1'),
          ],
          [edge('e2', 'input1', 'map1'), ...edges],
        );
      const unwired = validateWorkflow(withMap([edge('e3', 'map1', 'llm1', 'item')]));
      expect(find(unwired, 'map-unclosed')).toMatchObject([{ level: 'warning', nodeId: 'map1' }]);

      const wired = validateWorkflow(
        withMap([
          edge('e3', 'map1', 'llm1', 'item'),
          edge('e4', 'llm1', 'map1', undefined, 'next'),
        ]),
      );
      expect(find(wired, 'map-unclosed')).toEqual([]);
      // The item→…→next wiring is itself a cycle: the existing cycle rule covers it, no new rule needed.
      expect(find(wired, 'graph.cycle-no-limit')).toMatchObject([{ level: 'warning' }]);
    });
  });

  describe('references', () => {
    const withValue = (value: string, nodes: Doc[] = [], edges: Doc[] = []) => {
      const wf = build(nodes, edges);
      wf.nodes[1]!.config = { value };
      return wf;
    };

    it('a valid reference and a valid variable reference pass', () => {
      const wf = withValue('{{input1.x}} {{$vars.team}}');
      wf.variables = [{ name: 'team', type: 'string' }];
      expect(validateWorkflow(wf)).toEqual([]);
    });

    it('ref.syntax', () => {
      const issues = validateWorkflow(withValue('{{a b}}'));
      expect(find(issues, 'ref.syntax')).toMatchObject([
        { level: 'error', nodeId: 'output1', path: 'value' },
      ]);
    });

    it('ref.unknown-root', () => {
      const issues = validateWorkflow(withValue('{{ghost.x}}'));
      expect(find(issues, 'ref.unknown-root')).toMatchObject([
        { level: 'error', nodeId: 'output1' },
      ]);
    });

    it.each(['{{$vars.missing}}', '{{$vars}}'])('ref.unknown-variable for %s', (value) => {
      const issues = validateWorkflow(withValue(value));
      expect(find(issues, 'ref.unknown-variable')).toMatchObject([
        { level: 'error', nodeId: 'output1' },
      ]);
    });

    it('ref.not-upstream', () => {
      const issues = validateWorkflow(
        withValue('{{llm1.text}}', [llm('llm1')], [edge('e2', 'input1', 'llm1')]),
      );
      expect(find(issues, 'ref.not-upstream')).toMatchObject([
        { level: 'error', nodeId: 'output1' },
      ]);
    });

    it('a self-reference outside a cycle is ref.not-upstream', () => {
      const issues = validateWorkflow(
        build([llm('llm1', '{{llm1.text}}')], [edge('e2', 'input1', 'llm1')]),
      );
      expect(find(issues, 'ref.not-upstream')).toMatchObject([{ nodeId: 'llm1' }]);
    });

    it.each([
      ['{{input1.nope}}', 1],
      ['{{input1.x}}', 0],
      ['{{input1}}', 0],
    ])('ref.unknown-path for %s', (value, count) => {
      expect(find(validateWorkflow(withValue(value)), 'ref.unknown-path')).toHaveLength(count);
    });

    it('ref.unknown-path is skipped when the target has any-shaped output', () => {
      const wf = build(
        [llm('llm1', 'p', { outputSchema: { type: 'object' } })],
        [edge('e2', 'input1', 'llm1'), edge('e3', 'llm1', 'output1')],
      );
      wf.nodes[1]!.config = { value: '{{llm1.whatever.deep}}' };
      expect(find(validateWorkflow(wf), 'ref.unknown-path')).toEqual([]);
    });

    it('ref.backward: a reference through a cycle warns, never errors', () => {
      const wf = build(
        [
          llm('llm1', 'previous: {{cond1.branch}}'),
          {
            id: 'cond1',
            type: 'condition',
            config: {
              branches: [
                { id: 'again', when: '{{llm1.text}} contains x' },
                { id: 'done', else: true },
              ],
            },
          },
        ],
        [
          edge('e2', 'input1', 'llm1'),
          edge('e3', 'llm1', 'cond1'),
          edge('e4', 'cond1', 'llm1', 'again'),
          edge('e5', 'cond1', 'output1', 'done'),
        ],
        { settings: { maxIterations: 5 } },
      );
      const issues = validateWorkflow(wf);
      expect(errors(issues)).toEqual([]);
      // Only llm1's reference goes round the loop; cond1 reads llm1, which runs before it in the same pass.
      expect(find(issues, 'ref.backward').map((i) => i.nodeId)).toEqual(['llm1']);
      expect(find(issues, 'ref.backward').every((i) => i.level === 'warning')).toBe(true);
    });

    it('ref.backward is not raised for references that follow the loop direction', () => {
      const wf = build(
        [
          llm('writer', '{{input1.text}}'),
          llm('critic', '{{writer.text}}'),
          {
            id: 'gate',
            type: 'condition',
            config: {
              branches: [
                { id: 'again', when: '{{critic.text}} contains x' },
                { id: 'done', else: true },
              ],
            },
          },
        ],
        [
          edge('e2', 'input1', 'writer'),
          edge('e3', 'writer', 'critic'),
          edge('e4', 'critic', 'gate'),
          edge('e5', 'gate', 'writer', 'again'),
          edge('e6', 'gate', 'output1', 'done'),
        ],
        { settings: { maxIterations: 5 } },
      );
      expect(find(validateWorkflow(wf), 'ref.backward')).toEqual([]);
    });

    it('a self-reference inside a cycle is ref.backward', () => {
      const wf = build(
        [
          llm('llm1', '{{llm1.text}}'),
          {
            id: 'cond1',
            type: 'condition',
            config: {
              branches: [
                { id: 'again', when: '1 == 1' },
                { id: 'done', else: true },
              ],
            },
          },
        ],
        [
          edge('e2', 'input1', 'llm1'),
          edge('e3', 'llm1', 'cond1'),
          edge('e4', 'cond1', 'llm1', 'again'),
          edge('e5', 'cond1', 'output1', 'done'),
        ],
        { settings: { maxIterations: 5 } },
      );
      const issues = validateWorkflow(wf);
      expect(find(issues, 'ref.backward')).toMatchObject([{ level: 'warning', nodeId: 'llm1' }]);
      expect(find(issues, 'ref.not-upstream')).toEqual([]);
    });

    it('nodes may be called `vars` or `input`', () => {
      const wf = WorkflowSchema.parse({
        schemaVersion: 2,
        id: 'x',
        name: 'x',
        variables: [{ name: 'v', type: 'string' }],
        nodes: [
          { id: 'input', type: 'input', config: { fields: [{ name: 'x', type: 'string' }] } },
          llm('vars', '{{input.x}}'),
          { id: 'out', type: 'output', config: { value: '{{vars.text}} {{input.x}} {{$vars.v}}' } },
        ],
        edges: [edge('e1', 'input', 'vars'), edge('e2', 'vars', 'out')],
      });
      expect(validateWorkflow(wf)).toEqual([]);
    });

    describe('ref.type-mismatch', () => {
      const cond = (when: string) => ({
        id: 'cond1',
        type: 'condition',
        config: {
          branches: [
            { id: 'yes', when },
            { id: 'no', else: true },
          ],
        },
      });
      const withCondition = (when: string, nodes: Doc[] = [], upstream = 'input1') =>
        build(
          [...nodes, cond(when)],
          [
            edge('e2', upstream, 'cond1'),
            edge('e3', 'cond1', 'output1', 'yes'),
            edge('e4', 'cond1', 'output1', 'no'),
          ],
        );

      it('warns for a numeric operator against a string-typed reference', () => {
        const issues = validateWorkflow(withCondition('{{input1.x}} > 5'));
        expect(find(issues, 'ref.type-mismatch')).toMatchObject([
          { level: 'warning', nodeId: 'cond1', path: 'branches[0].when' },
        ]);
      });

      it.each(['>', '>=', '<', '<='])('warns for %s but not for a number-typed reference', (op) => {
        const numeric = {
          id: 'n1',
          type: 'input',
          config: { fields: [{ name: 'n', type: 'number' }] },
        };
        expect(
          find(validateWorkflow(withCondition(`{{input1.x}} ${op} 5`)), 'ref.type-mismatch'),
        ).toHaveLength(1);
        expect(
          find(
            validateWorkflow(withCondition(`{{n1.n}} ${op} 5`, [numeric], 'n1')),
            'ref.type-mismatch',
          ),
        ).toEqual([]);
      });

      it('does not warn for an untyped reference (tool.result)', () => {
        const tool = { id: 'tool1', type: 'tool', config: { tool: 't', arguments: {} } };
        expect(
          find(
            validateWorkflow(withCondition('{{tool1.result}} > 5', [tool], 'tool1')),
            'ref.type-mismatch',
          ),
        ).toEqual([]);
      });

      it('does not warn for == or contains', () => {
        expect(
          find(validateWorkflow(withCondition('{{input1.x}} == 5')), 'ref.type-mismatch'),
        ).toEqual([]);
        expect(
          find(validateWorkflow(withCondition('{{input1.x}} contains 5')), 'ref.type-mismatch'),
        ).toEqual([]);
      });

      it('does not warn when the reference is embedded in a larger operand', () => {
        expect(
          find(validateWorkflow(withCondition('prefix{{input1.x}} > 5')), 'ref.type-mismatch'),
        ).toEqual([]);
      });
    });
  });

  it('reports multiple problems at once: workflow-level, then edges, then nodes in order', () => {
    const wf = build(
      [llm('llm1', '{{ghost.x}}')],
      [edge('e2', 'input1', 'llm1'), edge('e3', 'input1', 'nowhere')],
    );
    wf.nodes[1]!.config = { value: '{{nope.y}}' }; // output1
    const issues = validateWorkflow(wf);
    expect(issues.map((i) => [i.code, i.nodeId ?? i.edgeId])).toEqual([
      ['edge.node-missing', 'e3'],
      ['ref.unknown-root', 'output1'],
      ['ref.unknown-root', 'llm1'],
      ['graph.dead-end', 'llm1'],
    ]);
  });
});

describe('annotations', () => {
  const withAnnotations = (annotations: unknown[]) =>
    WorkflowSchema.parse({ ...base(), annotations });

  it('add no issues and do not disturb the graph rules', () => {
    const wf = withAnnotations([
      { id: 'note1', kind: 'note', text: 'hi' },
      { id: 'group1', kind: 'group', title: 'G', members: ['input1', 'output1', 'note1'] },
    ]);
    expect(validateWorkflow(wf)).toEqual(validateWorkflow(base()));
  });

  it('annotation.id-duplicate when an id collides with a node or another annotation', () => {
    const wf = withAnnotations([
      { id: 'input1', kind: 'note' },
      { id: 'n', kind: 'note' },
      { id: 'n', kind: 'group' },
    ]);
    const dupes = validateWorkflow(wf).filter((i) => i.code === 'annotation.id-duplicate');
    expect(dupes.map((i) => i.nodeId)).toEqual(['input1', 'n']);
    expect(dupes.every((i) => i.level === 'error')).toBe(true);
  });

  it('annotation.member-missing warns for an unknown member', () => {
    const wf = withAnnotations([{ id: 'group1', kind: 'group', members: ['input1', 'ghost'] }]);
    const found = validateWorkflow(wf).filter((i) => i.code === 'annotation.member-missing');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ level: 'warning', nodeId: 'group1' });
    expect(found[0]!.message).toContain('ghost');
  });

  it('never lets a note satisfy a reference', () => {
    const wf = WorkflowSchema.parse({
      ...base(),
      nodes: [...base().nodes, llm('llm1', '{{note1.text}}')],
      annotations: [{ id: 'note1', kind: 'note', text: 'x' }],
    });
    expect(validateWorkflow(wf).some((i) => i.code.startsWith('ref.'))).toBe(true);
  });
});

describe('validateWorkflow: remaining branches', () => {
  const numericCondition = (
    when: string,
    nodes: Doc[] = [],
    upstream = 'input1',
    variables: Doc[] = [],
  ) =>
    build(
      [
        ...nodes,
        {
          id: 'cond1',
          type: 'condition',
          config: {
            branches: [
              { id: 'yes', when },
              { id: 'no', else: true },
            ],
          },
        },
      ],
      [
        edge('e2', upstream, 'cond1'),
        edge('e3', 'cond1', 'output1', 'yes'),
        edge('e4', 'cond1', 'output1', 'no'),
      ],
      { variables },
    );
  const mismatches = (wf: Workflow) => find(validateWorkflow(wf), 'ref.type-mismatch');

  it('compares a declared workflow variable against a number', () => {
    const variables = [
      { name: 'label', type: 'string' },
      { name: 'count', type: 'number' },
    ];
    expect(
      mismatches(numericCondition('{{$vars.label}} > 5', [], 'input1', variables)),
    ).toHaveLength(1);
    expect(mismatches(numericCondition('{{$vars.count}} > 5', [], 'input1', variables))).toEqual(
      [],
    );
    expect(
      mismatches(numericCondition('{{$vars.label.deep}} > 5', [], 'input1', variables)),
    ).toEqual([]);
  });

  it('never warns when the referenced node is unknown, untyped or any-shaped', () => {
    const llmAny = llm('llm1', 'p', { outputSchema: { type: 'object' } });
    expect(mismatches(numericCondition('{{llm1.anything}} > 5', [llmAny], 'llm1'))).toEqual([]);
    expect(
      mismatches(
        numericCondition(
          '{{mystery.x}} > 5',
          [{ id: 'mystery', type: 'mystery', config: {} }],
          'mystery',
        ),
      ),
    ).toEqual([]);
    expect(mismatches(numericCondition('{{ghost.x}} > 5'))).toEqual([]);
  });

  it('skips path checks for a reference into a node of unknown type', () => {
    const wf = build(
      [{ id: 'mystery', type: 'mystery', config: {} }],
      [edge('e2', 'input1', 'mystery'), edge('e3', 'mystery', 'output1')],
    );
    wf.nodes[1]!.config = { value: '{{mystery.anything}}' };
    expect(find(validateWorkflow(wf), 'ref.unknown-path')).toEqual([]);
  });

  describe('with temporary node types', () => {
    afterEach(() => {
      delete builtInNodeTypes.strictish;
      delete builtInNodeTypes.unlabelled;
      delete builtInNodeTypes.uncoded;
    });

    it('node.rule for a definition rule without its own code', () => {
      builtInNodeTypes.uncoded = {
        ...builtInNodeTypes.output!,
        type: 'uncoded',
        validate: () => [{ message: 'nope' }],
      };
      const issues = validateWorkflow(
        build([{ id: 'c1', type: 'uncoded', config: { value: '' } }], [edge('e2', 'input1', 'c1')]),
      );
      expect(find(issues, 'node.rule')).toMatchObject([{ level: 'error', nodeId: 'c1' }]);
    });

    it('reports a config issue without a path with no path', () => {
      builtInNodeTypes.strictish = {
        ...builtInNodeTypes.output!,
        type: 'strictish',
        configSchema: z.object({}).strict(),
      };
      const issues = validateWorkflow(
        build(
          [{ id: 's1', type: 'strictish', config: { extra: 1 } }],
          [edge('e2', 'input1', 's1')],
        ),
      );
      expect(find(issues, 'node.config-invalid')).toMatchObject([
        { nodeId: 's1', path: undefined },
      ]);
    });

    it('names a dead branch by id when its port has no label', () => {
      builtInNodeTypes.unlabelled = {
        ...builtInNodeTypes.output!,
        type: 'unlabelled',
        ports: () => [
          { id: 'in', direction: 'in' },
          { id: 'left', direction: 'out', branch: true },
        ],
      };
      const issues = validateWorkflow(
        build(
          [{ id: 'u1', type: 'unlabelled', config: { value: '' } }],
          [edge('e2', 'input1', 'u1')],
        ),
      );
      expect(find(issues, 'graph.dead-branch')[0]!.message).toContain('Branch "left"');
    });
  });
});
