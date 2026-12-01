import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  fixtureDefinition,
  renderWithStore,
  serializeWorkflow,
  workflowStore,
} from '../editorTestUtils';
import { useImportFlow } from './useImportFlow';

const runAutoLayout = vi.fn<() => Promise<boolean>>();
vi.mock('../shared/useAutoLayout', () => ({
  useAutoLayout: () => ({ runAutoLayout, isLaying: false }),
}));

const withPositions = () => serializeWorkflow(fixtureDefinition());
const withoutPositions = () => {
  const def = fixtureDefinition();
  delete def.ui;
  return serializeWorkflow(def);
};

function Harness({ text }: { text: string }) {
  const { importText, dialog } = useImportFlow();
  return (
    <>
      <button type="button" onClick={() => importText(text)}>
        import
      </button>
      {dialog}
    </>
  );
}

const frames: FrameRequestCallback[] = [];
beforeEach(() => {
  runAutoLayout.mockReset();
  frames.length = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb));
});
afterEach(() => vi.restoreAllMocks());

const flushFrames = async () => {
  await act(async () => {
    frames.splice(0).forEach((cb) => cb(0));
    await Promise.resolve();
  });
};

describe('useImportFlow', () => {
  it('imports a positioned file at once and shows no dialog', async () => {
    renderWithStore(<Harness text={withPositions()} />);
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(runAutoLayout).not.toHaveBeenCalled();
  });

  it('shows the parse error of a bad file', async () => {
    renderWithStore(<Harness text="{nope" />);
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    expect(screen.getByRole('dialog', { name: "Can't import this file" })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Close' })[1]!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks before replacing unsaved edits, and can be cancelled or confirmed', async () => {
    renderWithStore(<Harness text={withPositions()} />);
    act(() => workflowStore.getState().updateMeta({ name: 'edited' }));
    expect(workflowStore.getState().dirty).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    expect(screen.getByRole('dialog', { name: 'Replace the open workflow?' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(workflowStore.getState().name).toBe('edited');

    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    await userEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect(workflowStore.getState().name).not.toBe('edited');
  });

  it('lays out a file without positions as part of opening it', async () => {
    runAutoLayout.mockResolvedValue(true);
    renderWithStore(<Harness text={withoutPositions()} />);
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    await flushFrames();
    expect(runAutoLayout).toHaveBeenCalled();
    expect(workflowStore.getState().dirty).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tells the user when automatic layout failed', async () => {
    runAutoLayout.mockResolvedValue(false);
    renderWithStore(<Harness text={withoutPositions()} />);
    await userEvent.click(screen.getByRole('button', { name: 'import' }));
    await flushFrames();
    expect(screen.getByText(/couldn't be arranged/)).toBeInTheDocument();
  });
});
