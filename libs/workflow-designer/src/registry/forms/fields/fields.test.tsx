import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';

import type { ValidationIssue } from '@openjcockpit/workflow-designer-core';
import {
  CheckboxField,
  JsonField,
  KeyValueField,
  ListField,
  NumberField,
  SelectField,
  TemplatedInput,
  TextAreaField,
  TextField,
} from '.';

const issues: ValidationIssue[] = [
  { level: 'error', code: 'x', message: 'Broken value', path: 'p' },
];

describe('shared field behavior', () => {
  const cases: [string, () => ReactElement][] = [
    [
      'TextField',
      () => <TextField label="Name" path="p" issues={issues} value="" onChange={() => {}} />,
    ],
    [
      'TextAreaField',
      () => <TextAreaField label="Name" path="p" issues={issues} value="" onChange={() => {}} />,
    ],
    [
      'TemplatedInput',
      () => <TemplatedInput label="Name" path="p" issues={issues} value="" onChange={() => {}} />,
    ],
    [
      'NumberField',
      () => <NumberField label="Name" path="p" issues={issues} value={1} onChange={() => {}} />,
    ],
    [
      'SelectField',
      () => (
        <SelectField
          label="Name"
          path="p"
          issues={issues}
          value="a"
          options={[{ value: 'a', label: 'A' }]}
          onChange={() => {}}
        />
      ),
    ],
    [
      'CheckboxField',
      () => <CheckboxField label="Name" path="p" issues={issues} checked onChange={() => {}} />,
    ],
    [
      'JsonField',
      () => <JsonField label="Name" path="p" issues={issues} value={{}} onChange={() => {}} />,
    ],
  ];

  it.each(cases)('%s has an accessible name and exposes a matching issue', (_, ui) => {
    render(ui());
    const input = screen.getByLabelText('Name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy.split(' ').pop()!)).toHaveTextContent(
      'Broken value',
    );
  });

  it('is not invalid without a matching issue', () => {
    render(<TextField label="Name" path="other" issues={issues} value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
  });

  it('TemplatedInput shows its default hint unless given one', () => {
    const { rerender } = render(<TemplatedInput label="T" value="" onChange={() => {}} />);
    expect(screen.getByText(/Use {{node.field}}/)).toBeInTheDocument();
    rerender(<TemplatedInput label="T" hint="Mine" value="" onChange={() => {}} />);
    expect(screen.queryByText(/Use {{node.field}}/)).not.toBeInTheDocument();
    expect(screen.getByText('Mine')).toBeInTheDocument();
  });
});

describe('NumberField', () => {
  it('commits valid numbers, undefined when cleared, and nothing for junk', async () => {
    const onChange = vi.fn();
    render(<NumberField label="N" value={2} onChange={onChange} />);
    const input = screen.getByLabelText('N');
    await userEvent.clear(input);
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    onChange.mockClear();
    await userEvent.type(input, '1.5');
    expect(onChange).toHaveBeenLastCalledWith(1.5);
    onChange.mockClear();
    await userEvent.clear(input);
    onChange.mockClear();
    await userEvent.type(input, 'abc');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a number.')).toBeInTheDocument();
  });

  it('keeps the typed text when the stored value changes while focused', async () => {
    const { rerender } = render(<NumberField label="N" value={2} onChange={() => {}} />);
    const input = screen.getByLabelText('N');
    await userEvent.type(input, '5');
    rerender(<NumberField label="N" value={9} onChange={() => {}} />);
    expect(input).toHaveValue('25');
    await userEvent.tab();
    expect(input).toHaveValue('9');
  });

  it('restores the stored value on blur', async () => {
    render(<NumberField label="N" value={2} onChange={() => {}} />);
    const input = screen.getByLabelText('N');
    await userEvent.type(input, 'x');
    await userEvent.tab();
    expect(input).toHaveValue('2');
    expect(screen.queryByText('Enter a number.')).not.toBeInTheDocument();
  });
});

describe('SelectField', () => {
  it('keeps an unknown current value as an extra option', () => {
    render(
      <SelectField
        label="S"
        value="mystery"
        options={[{ value: 'a', label: 'A' }]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('option', { name: 'mystery (unknown)' })).toBeInTheDocument();
    expect(screen.getByLabelText('S')).toHaveValue('mystery');
  });

  it('renders an empty option when the value is empty and there is no placeholder', () => {
    render(
      <SelectField label="S" value="" options={[{ value: 'a', label: 'A' }]} onChange={() => {}} />,
    );
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getByLabelText('S')).toHaveValue('');
  });

  it('shows the placeholder while the value is empty', () => {
    render(
      <SelectField
        label="S"
        value=""
        placeholder="Choose…"
        options={[{ value: 'a', label: 'A' }]}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('option', { name: 'Choose…' })).toBeInTheDocument();
  });
});

describe('FieldShell', () => {
  it('marks a required field', () => {
    render(<TextField label="Name" required value="" onChange={() => {}} />);
    expect(screen.getByLabelText(/^Name/)).toBeRequired();
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });

  it('looks up issues without an issues array', () => {
    render(<TextField label="Name" path="p" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
  });
});

describe('CheckboxField', () => {
  it('shows a hint and links it to the checkbox', () => {
    render(<CheckboxField label="C" hint="Because" checked={false} onChange={() => {}} />);
    const describedBy = screen.getByLabelText('C').getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)).toHaveTextContent('Because');
  });

  it('can be disabled', () => {
    render(<CheckboxField label="C" disabled checked={false} onChange={() => {}} />);
    expect(screen.getByLabelText('C')).toBeDisabled();
  });

  it('reports the new checked state', async () => {
    const onChange = vi.fn();
    render(<CheckboxField label="C" checked={false} onChange={onChange} />);
    await userEvent.click(screen.getByLabelText('C'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('JsonField', () => {
  const paste = async (text: string) => {
    await userEvent.click(screen.getByLabelText('J'));
    await userEvent.clear(screen.getByLabelText('J'));
    if (text) await userEvent.paste(text);
  };

  it('commits parsed JSON, and undefined when emptied', async () => {
    const onChange = vi.fn();
    render(<JsonField label="J" value={{ a: 1 }} onChange={onChange} />);
    await paste('{"b":2}');
    expect(onChange).toHaveBeenLastCalledWith({ b: 2 });
    await paste('');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('commits nothing for invalid JSON and keeps the draft after blur', async () => {
    const onChange = vi.fn();
    render(<JsonField label="J" value={{ a: 1 }} onChange={onChange} />);
    await paste('{oops');
    onChange.mockClear();
    await userEvent.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText('J')).toHaveValue('{oops');
    expect(screen.getByLabelText('J')).toHaveAttribute('aria-invalid', 'true');
  });

  it('reports a generic message when parsing throws something that is not an Error', () => {
    const realParse = JSON.parse.bind(JSON);
    vi.spyOn(JSON, 'parse').mockImplementation((text: string) => {
      if (text === '{bad') throw 'boom';
      return realParse(text) as unknown;
    });
    try {
      render(<JsonField label="J" value={{}} onChange={() => {}} />);
      fireEvent.change(screen.getByLabelText('J'), { target: { value: '{bad' } });
      expect(screen.getByLabelText('J')).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText('Invalid JSON.')).toBeInTheDocument();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('rejects values that fail validate', async () => {
    const onChange = vi.fn();
    render(
      <JsonField
        label="J"
        value={{}}
        validate={(v) => (Array.isArray(v) ? 'No arrays' : undefined)}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByLabelText('J'), { target: { value: '[]' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('No arrays')).toBeInTheDocument();
  });
});

describe('ListField', () => {
  const setup = (items: string[], extra: Partial<Parameters<typeof ListField<string>>[0]> = {}) => {
    const onChange = vi.fn();
    render(
      <ListField<string>
        label="Things"
        itemLabel="Thing"
        items={items}
        onChange={onChange}
        createItem={(all) => `new${all.length}`}
        renderItem={(item) => <span>{item}</span>}
        {...extra}
      />,
    );
    return onChange;
  };

  it('adds at the end by default and where insertAt says', async () => {
    const onChange = setup(['a', 'b']);
    await userEvent.click(screen.getByRole('button', { name: 'Add thing' }));
    expect(onChange).toHaveBeenCalledWith(['a', 'b', 'new2']);
  });

  it('respects insertAt', async () => {
    const onChange = setup(['a', 'b'], { insertAt: () => 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Add thing' }));
    expect(onChange).toHaveBeenCalledWith(['a', 'new2', 'b']);
  });

  it('removes the right row and passes a new array', async () => {
    const items = ['a', 'b', 'c'];
    const onChange = setup(items);
    await userEvent.click(screen.getByRole('button', { name: 'Remove thing 2' }));
    expect(onChange).toHaveBeenCalledWith(['a', 'c']);
    expect(onChange.mock.calls[0]![0]).not.toBe(items);
  });

  it('swaps rows and disables moves at the ends', async () => {
    const onChange = setup(['a', 'b', 'c']);
    expect(screen.getByRole('button', { name: 'Move up thing 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down thing 3' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move down thing 1' }));
    expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
    await userEvent.click(screen.getByRole('button', { name: 'Move up thing 3' }));
    expect(onChange).toHaveBeenLastCalledWith(['a', 'c', 'b']);
  });

  it('names rows with a legend and shows list-level issues', () => {
    setup(['a'], { path: 'p', issues });
    expect(screen.getByRole('group', { name: 'Thing 1' })).toBeInTheDocument();
    expect(screen.getByText('Broken value')).toBeInTheDocument();
  });

  it('updates one row', async () => {
    const onChange = vi.fn();
    render(
      <ListField<string>
        label="Things"
        itemLabel="Thing"
        items={['a', 'b']}
        onChange={onChange}
        createItem={() => ''}
        renderItem={(item, _i, update) => (
          <button onClick={() => update(item + '!')}>{`edit ${item}`}</button>
        )}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'edit b' }));
    expect(onChange).toHaveBeenCalledWith(['a', 'b!']);
  });
});

describe('KeyValueField', () => {
  function Harness({
    initial,
    onChange,
  }: {
    initial: Record<string, string>;
    onChange?(v: Record<string, string>): void;
  }) {
    const [value, setValue] = useState(initial);
    return (
      <KeyValueField
        label="Pairs"
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange?.(v);
        }}
      />
    );
  }

  it('adds and removes rows', async () => {
    const onChange = vi.fn();
    render(<Harness initial={{ a: '1' }} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    expect(onChange).toHaveBeenLastCalledWith({ a: '1', key1: '' });
    await userEvent.click(screen.getByRole('button', { name: 'Remove entry 1' }));
    expect(onChange).toHaveBeenLastCalledWith({ key1: '' });
  });

  it('keeps the row position when a key is renamed', async () => {
    const onChange = vi.fn();
    render(<Harness initial={{ a: '1', b: '2' }} onChange={onChange} />);
    const key = screen.getAllByLabelText('Key')[0]!;
    await userEvent.type(key, 'z');
    expect(Object.keys(onChange.mock.calls.slice(-1)[0]![0])).toEqual(['az', 'b']);
  });

  it('does not commit a colliding key and shows a message', async () => {
    const onChange = vi.fn();
    render(<Harness initial={{ a: '1', ab: '2' }} onChange={onChange} />);
    await userEvent.type(screen.getAllByLabelText('Key')[0]!, 'b');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Duplicate key.')).toBeInTheDocument();
  });
});
