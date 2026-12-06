import { act } from '@testing-library/react';
import { useEffect } from 'react';

import type { LayoutInput } from '@openjcockpit/workflow-designer-core/layout';
import { loadFixture } from '../inspector/inspectorTestUtils';
import { useUiStore } from '../uiStore';
import { useAutoLayout } from './useAutoLayout';
import { renderWithStore, workflowStore } from '../editorTestUtils';
import { FIT_VIEW_OPTIONS } from '../canvas/fitView';

const fitView = vi.fn();
vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return { ...actual, useReactFlow: () => ({ ...actual.useReactFlow(), fitView }) };
});

type Positions = Record<string, { x: number; y: number }>;
const computeLayout = vi.fn<(input: LayoutInput) => Promise<Positions>>();
vi.mock('@openjcockpit/workflow-designer-core/layout', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@openjcockpit/workflow-designer-core/layout')>();
  return { ...actual, computeLayout: (input: LayoutInput) => computeLayout(input) };
});

let layout: ReturnType<typeof useAutoLayout>;
function Harness() {
  const current = useAutoLayout();
  useEffect(() => {
    layout = current;
  });
  return null;
}

const run = async () => {
  let result: boolean | undefined;
  await act(async () => {
    result = await layout.runAutoLayout();
  });
  return result;
};
const position = (id: string) => workflowStore.getState().nodes.find((n) => n.id === id)!.position;

beforeEach(() => {
  fitView.mockClear();
  computeLayout.mockReset();
  loadFixture();
  act(() => useUiStore.setState({ snapToGrid: true, layoutError: undefined }));
  renderWithStore(<Harness />);
});

describe('useAutoLayout', () => {
  it('has nothing to do for a graph without workflow nodes', async () => {
    act(() => workflowStore.getState().reset());
    expect(await run()).toBe(true);
    expect(computeLayout).not.toHaveBeenCalled();
  });

  it('places the nodes from the layout, snapped to the grid, and fits the view', async () => {
    computeLayout.mockResolvedValue({ llm1: { x: 33, y: 50 } });
    expect(await run()).toBe(true);
    expect(position('llm1').x % 16).toBe(0);
    expect(position('llm1').y % 16).toBe(0);
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(fitView).toHaveBeenCalledWith({ ...FIT_VIEW_OPTIONS, duration: 0 });
    expect(layout.isLaying).toBe(false);
  });

  it('keeps unsnapped positions when snapping is off', async () => {
    act(() => useUiStore.setState({ snapToGrid: false }));
    const before = position('llm1');
    computeLayout.mockResolvedValue({ llm1: { x: 0.5, y: 0.25 } });
    await run();
    expect(position('llm1').x).not.toBe(before.x);
    expect(Number.isInteger(position('llm1').x)).toBe(false);
  });

  it('discards a result when the graph was edited while it was computed', async () => {
    computeLayout.mockImplementation(async () => {
      workflowStore.getState().removeNodes(['out_low']);
      return { llm1: { x: 999, y: 999 } };
    });
    const before = position('llm1');
    expect(await run()).toBe(true);
    expect(position('llm1')).toEqual(before);
    expect(fitView).not.toHaveBeenCalled();
  });

  it('reports a failed layout and clears it on the next attempt', async () => {
    computeLayout.mockRejectedValueOnce(new Error('elk'));
    expect(await run()).toBe(false);
    expect(useUiStore.getState().layoutError).toBe("Couldn't arrange the graph.");
    expect(layout.isLaying).toBe(false);
    computeLayout.mockResolvedValue({});
    expect(await run()).toBe(true);
    expect(useUiStore.getState().layoutError).toBeUndefined();
  });

  it('describes each node to the layout by its ports and measured size', async () => {
    act(() =>
      workflowStore.setState({
        nodes: [
          ...workflowStore
            .getState()
            .nodes.map((n) =>
              n.id === 'llm1' ? { ...n, measured: { width: 300, height: 90 } } : n,
            ),
          {
            id: 'odd',
            type: 'mystery',
            position: { x: 0, y: 0 },
            data: { config: {}, join: 'any' },
          },
          { id: 'bare', position: { x: 0, y: 0 }, data: { config: {}, join: 'any' } },
          {
            id: 'bad',
            type: 'llm',
            position: { x: 0, y: 0 },
            data: { config: { provider: 5 }, join: 'any' },
          },
        ],
      } as never),
    );
    computeLayout.mockResolvedValue({});
    await run();
    const input = computeLayout.mock.calls[0]![0];
    const byId = (id: string) => input.nodes.find((n) => n.id === id)!;
    expect(byId('llm1')).toMatchObject({ width: 300, height: 90, inPorts: ['in'] });
    expect(byId('odd')).toMatchObject({ inPorts: ['in'], outPorts: ['out'] });
    expect(byId('bare')).toMatchObject({ inPorts: ['in'], outPorts: ['out'] });
    expect(byId('bad').inPorts).toEqual(['in']);
    expect(input.edges.length).toBe(workflowStore.getState().edges.length);
  });
});
