import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import type { CompletionContext } from './referenceCompletion';
import { ReferenceContext } from './ReferenceContext';
import { TemplatedInput } from './TemplatedInput';

const completion: CompletionContext = {
  nodeId: 'out',
  nodes: [
    {
      id: 'input1',
      type: 'input',
      outputPaths: [{ path: 'topic', type: 'string' }, { path: 'meta.author' }],
    },
    {
      id: 'jev1',
      type: 'jev',
      label: 'Classify',
      outputPaths: [{ path: 'urgency.choice', type: 'string' }, { path: 'flag' }],
    },
    { id: 'out', type: 'output', outputPaths: [] },
  ],
  adjacency: new Map([
    ['input1', ['jev1']],
    ['jev1', ['out']],
  ]),
  forward: new Map([
    ['input1', ['jev1']],
    ['jev1', ['out']],
  ]),
  variables: [{ name: 'tone', type: 'string' }],
};

function Harness({
  initial = '',
  multiline,
  provide = true,
  disabled,
}: {
  initial?: string;
  multiline?: boolean;
  provide?: boolean;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  const field = (
    <TemplatedInput
      label="Prompt"
      multiline={multiline}
      disabled={disabled}
      value={value}
      onChange={setValue}
    />
  );
  return provide ? (
    <ReferenceContext.Provider value={{ completion, endTypingRun }}>
      {field}
    </ReferenceContext.Provider>
  ) : (
    field
  );
}
const endTypingRun = vi.fn();
beforeEach(() => endTypingRun.mockClear());

const box = () => screen.getByLabelText<HTMLInputElement>('Prompt');
const options = () => screen.queryAllByRole('option').map((o) => o.textContent);

describe('TemplatedInput autocomplete', () => {
  it('opens on {{ with the roots and filters as you type', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.type(box(), 'hi {{{{');
    expect(options()).toEqual(['input1.input', 'jev1.jev · Classify', '$vars.1 variable']);
    await user.type(box(), 'j');
    expect(options()).toEqual(['jev1.jev · Classify']);
    expect(box()).toHaveAttribute('aria-expanded', 'true');
    expect(box()).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[0]!.id);
  });

  it('accepts a root with Enter and continues into its paths, then closes the reference', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), '{{{{jev');
    await user.keyboard('{Enter}');
    expect(box().value).toBe('{{jev1.');
    expect(options().map((o) => o?.split(/(?=[a-z]+ ·|more)/)[0])).toEqual(
      expect.arrayContaining(['jev1.urgency.', 'jev1.flag']),
    );
    await user.keyboard('{ArrowDown}{Enter}');
    expect(box().value).toBe('{{jev1.flag}}');
    expect(box().selectionStart).toBe(13);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(endTypingRun).toHaveBeenCalledTimes(4);
  });

  it('accepts with Tab and with a mouse click', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), '{{{{$vars.');
    await user.keyboard('{Tab}');
    expect(box().value).toBe('{{$vars.tone}}');
    await user.clear(box());
    await user.type(box(), '{{{{inp');
    await user.click(screen.getByRole('option'));
    expect(box().value).toBe('{{input1.');
    expect(box()).toHaveFocus();
  });

  it('does not add a second }}', async () => {
    const user = userEvent.setup();
    render(<Harness initial="{{jev1.fl}}" />);
    fireEvent.focus(box());
    box().setSelectionRange(9, 9);
    fireEvent.select(box());
    await user.keyboard('{Enter}');
    expect(box().value).toBe('{{jev1.flag}}');
  });

  it('Escape closes the list without reaching outer handlers, and typing on keeps it closed until a new {{', async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- test double that observes whether Escape bubbles
      <div onKeyDown={outer}>
        <Harness />
      </div>,
    );
    await user.type(box(), '{{{{jev');
    outer.mockClear();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    await user.type(box(), '1');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.keyboard('{Escape}');
    expect(outer).toHaveBeenCalled(); // closed already, so Escape passes through
    await user.type(box(), ' {{{{');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('wraps around with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), '{{{{');
    await user.keyboard('{ArrowUp}');
    expect(screen.getAllByRole('option')[2]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('works in a textarea', async () => {
    const user = userEvent.setup();
    render(<Harness multiline initial={'line one\n'} />);
    await user.type(box(), '{{{{inp{Enter}');
    expect(box().value).toBe('line one\n{{input1.');
  });

  it('closes on blur', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), '{{{{');
    fireEvent.blur(box());
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('does nothing without a provider, when disabled, or while composing', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness provide={false} />);
    await user.type(box(), '{{{{');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box()).not.toHaveAttribute('role', 'combobox');
    unmount();

    const second = render(<Harness disabled initial="{{" />);
    fireEvent.focus(box());
    expect(screen.queryByRole('listbox')).toBeNull();
    second.unmount();

    render(<Harness />);
    fireEvent.compositionStart(box());
    await user.type(box(), '{{{{');
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.compositionEnd(box());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('does not open for an escaped or closed {{', async () => {
    const user = userEvent.setup();
    render(<Harness initial={'\\{{'} />);
    await user.click(box());
    await user.keyboard('{End}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('TemplatedInput edge cases', () => {
  it('ignores caret events from a control that reports no selection', () => {
    render(<Harness initial="{{" />);
    const el = box();
    fireEvent.focus(el);
    Object.defineProperty(el, 'selectionStart', { configurable: true, get: () => null });
    fireEvent.keyUp(el, { key: 'a' });
    // The caret never moved to the end, so no reference query is open.
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('accepts nothing when the highlighted option vanished after the context changed', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const Wrapper = ({ ctx }: { ctx: CompletionContext }) => {
      const [value, setValue] = useState('');
      return (
        <ReferenceContext.Provider value={{ completion: ctx, endTypingRun }}>
          <TemplatedInput
            label="Prompt"
            value={value}
            onChange={(v) => {
              onChange(v);
              setValue(v);
            }}
          />
        </ReferenceContext.Provider>
      );
    };
    const { rerender } = render(<Wrapper ctx={completion} />);
    await user.type(box(), '{{{{');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(options()).toHaveLength(3);
    rerender(<Wrapper ctx={{ ...completion, nodes: [completion.nodes[0]!], variables: [] }} />);
    expect(options()).toEqual(['input1.input', '$vars.0 variables']);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledTimes(2); // the two typed braces only
    expect(box().value).toBe('{{');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});
