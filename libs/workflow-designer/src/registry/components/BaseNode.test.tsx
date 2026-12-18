import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactFlowProvider, type Edge } from '@xyflow/react';

import type { AppNode } from '@openjcockpit/workflow-designer-core';
import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import { IssuesContext, NodeActionsContext } from '../issues';
import { BaseNode } from './BaseNode';
import { conditionMeta, jevMeta, llmMeta, mapMeta, outputMeta } from './meta';
import type { NodeMeta } from './meta';

function renderNode(
  meta: NodeMeta,
  data: Partial<AppNode['data']> & { config?: unknown },
  opts: { issues?: ValidationIssue[]; edges?: Edge[] } = {},
) {
  const props = {
    id: 'n1',
    type: meta.def.type,
    data: { join: 'any', config: {}, ...data },
  } as never;
  const nodes = [{ id: 'n1', position: { x: 0, y: 0 }, data: {} }];
  const issues = new Map(opts.issues ? [['n1', opts.issues]] : []);
  return render(
    <ReactFlowProvider initialNodes={nodes} initialEdges={opts.edges ?? []}>
      <IssuesContext.Provider value={issues}>
        <BaseNode {...(props as object as Parameters<typeof BaseNode>[0])} meta={meta} />
      </IssuesContext.Provider>
    </ReactFlowProvider>,
  );
}

const handles = (c: HTMLElement) =>
  [...c.querySelectorAll('.react-flow__handle')].map((h) => ({
    id: h.getAttribute('data-handleid'),
    kind: h.classList.contains('source') ? 'source' : 'target',
  }));

const llmConfig = { provider: 'anthropic', model: 'claude-sonnet-5', prompt: '' };
const issue = (level: 'error' | 'warning'): ValidationIssue => ({ level, code: 'x', message: 'm' });

describe('BaseNode', () => {
  it('renders label and summary, falling back to the type label', () => {
    const { unmount } = renderNode(llmMeta, { label: 'Mine', config: llmConfig });
    expect(screen.getByText(/Mine/)).toBeInTheDocument();
    expect(screen.getByText('anthropic · claude-sonnet-5')).toBeInTheDocument();
    unmount();
    renderNode(llmMeta, { config: llmConfig });
    expect(screen.getByText(/LLM/)).toBeInTheDocument();
  });

  it('renders one handle per port', () => {
    const { container } = renderNode(llmMeta, { config: llmConfig });
    expect(handles(container)).toEqual([
      { id: 'in', kind: 'target' },
      { id: 'out', kind: 'source' },
    ]);
  });

  it('renders one out handle per condition branch', () => {
    const { container } = renderNode(conditionMeta, {
      config: {
        branches: [
          { id: 'a', when: '1 == 1' },
          { id: 'else', else: true },
        ],
      },
    });
    expect(handles(container)).toEqual([
      { id: 'in', kind: 'target' },
      { id: 'a', kind: 'source' },
      { id: 'else', kind: 'source' },
    ]);
    expect(container.querySelectorAll('[data-branch="true"]')).toHaveLength(2);
  });

  it('renders one out handle per jev option', () => {
    const { container } = renderNode(jevMeta, {
      config: {
        model: 'm',
        state: 's',
        questions: [
          {
            id: 'q',
            type: 'choice',
            instructions: '',
            criteria: {
              options: [
                { id: 'a', label: 'A' },
                { id: 'b', label: 'B' },
              ],
            },
          },
        ],
      },
    });
    expect(handles(container).map((h) => h.id)).toEqual(['in', 'out', 'q.a', 'q.b']);
  });

  it('renders two labeled target handles for a node with two in ports (map), single stays unstyled otherwise', () => {
    const { container } = renderNode(mapMeta, {
      config: { items: '{{a.b}}', concurrency: 'sequential' },
    });
    expect(handles(container)).toEqual([
      { id: 'in', kind: 'target' },
      { id: 'next', kind: 'target' },
      { id: 'item', kind: 'source' },
      { id: 'done', kind: 'source' },
    ]);
    expect(screen.getByText('next')).toBeInTheDocument();
    // single-in-port types render unchanged: no visible label, same as before this change.
    const { container: single } = renderNode(llmMeta, { config: llmConfig });
    expect(single.querySelector('[data-handleid="in"] span')).toBeNull();
  });

  it('labels every handle, even a single unlabeled one', () => {
    const { container } = renderNode(llmMeta, { config: llmConfig });
    expect(container.querySelector('[data-handleid="in"]')).toHaveAttribute('aria-label', 'in');
    expect(container.querySelector('[data-handleid="out"]')).toHaveAttribute('aria-label', 'out');

    const { container: multi } = renderNode(mapMeta, {
      config: { items: '{{a.b}}', concurrency: 'sequential' },
    });
    expect(multi.querySelector('[data-handleid="next"]')).toHaveAttribute('aria-label', 'next');
  });

  it('falls back to default ports for invalid config', () => {
    const { container } = renderNode(conditionMeta, { config: { branches: 'nope' } });
    expect(handles(container).map((h) => h.id)).toEqual(['in', 'branch1', 'else']);
  });

  it('shows the issue badge by severity', () => {
    const none = renderNode(outputMeta, { config: { value: '' } });
    expect(screen.queryByRole('img')).toBeNull();
    none.unmount();

    const err = renderNode(
      outputMeta,
      { config: { value: '' } },
      { issues: [issue('error'), issue('warning')] },
    );
    const badge = screen.getByRole('img', { name: '1 error, 1 warning' });
    expect(badge).toHaveTextContent('1');
    expect(badge).toHaveAttribute('data-level', 'error');
    err.unmount();

    renderNode(outputMeta, { config: { value: '' } }, { issues: [issue('warning')] });
    expect(screen.getByRole('img', { name: '1 warning' })).toHaveAttribute('data-level', 'warning');
  });

  it('does not count an invalid config on top of the issues the validator reports for it', () => {
    renderNode(
      conditionMeta,
      { config: { branches: 'nope' } },
      { issues: [{ level: 'error', code: 'node.config-invalid', message: 'bad' }] },
    );
    expect(screen.getByRole('img', { name: '1 error' })).toHaveTextContent('1');
  });

  it('makes the badge a button that focuses the node when actions are provided', async () => {
    const focusNode = vi.fn();
    const showInProblems = vi.fn();
    const props = {
      id: 'n1',
      type: 'output',
      data: { join: 'any', config: { value: '' } },
    } as never;
    render(
      <ReactFlowProvider
        initialNodes={[{ id: 'n1', position: { x: 0, y: 0 }, data: {} }]}
        initialEdges={[]}
      >
        <NodeActionsContext.Provider
          value={{ focusNode, showInProblems, updateAnnotation: vi.fn() }}
        >
          <IssuesContext.Provider
            value={
              new Map([
                ['n1', [{ level: 'error', code: 'x', message: 'Broken thing', path: 'value' }]],
              ])
            }
          >
            <BaseNode {...(props as object as Parameters<typeof BaseNode>[0])} meta={outputMeta} />
          </IssuesContext.Provider>
        </NodeActionsContext.Provider>
      </ReactFlowProvider>,
    );
    const button = screen.getByRole('button', { name: '1 error' });
    await userEvent.click(button);
    expect(focusNode).toHaveBeenCalledWith('n1');
    fireEvent.click(button, { ctrlKey: true });
    expect(showInProblems).toHaveBeenCalledWith('n1');
    showInProblems.mockClear();
    await userEvent.hover(button);
    expect(screen.getByRole('dialog', { name: '1 error' })).toHaveTextContent('Broken thing');
    await userEvent.click(screen.getByText('Show in Problems'));
    expect(showInProblems).toHaveBeenCalledWith('n1');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows ALL only for join all with several incoming edges', () => {
    const e = (id: string): Edge => ({ id, source: id, target: 'n1' });
    const two = [e('a'), e('b')];
    const a = renderNode(outputMeta, { config: { value: '' }, join: 'all' }, { edges: two });
    expect(screen.queryByText('ALL')).toBeInTheDocument();
    a.unmount();
    const b = renderNode(outputMeta, { config: { value: '' }, join: 'any' }, { edges: two });
    expect(screen.queryByText('ALL')).toBeNull();
    b.unmount();
    renderNode(outputMeta, { config: { value: '' }, join: 'all' }, { edges: [e('a')] });
    expect(screen.queryByText('ALL')).toBeNull();
  });
});
