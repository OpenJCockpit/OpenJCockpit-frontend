import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { JevForm } from './JevForm';

const config = {
  model: 'jev-latest',
  state: 's',
  questions: [
    {
      id: 'urgency',
      type: 'choice',
      instructions: 'How urgent?',
      criteria: {
        options: [
          { id: 'high', label: 'High' },
          { id: 'low', label: 'Low' },
        ],
      },
    },
    { id: 'other', type: 'noul', instructions: 'x' },
  ],
};
const setup = (c: unknown = config) => {
  const onChange = vi.fn();
  render(<JevForm nodeId="n" config={structuredClone(c)} issues={[]} onChange={onChange} />);
  return onChange;
};

describe('JevForm', () => {
  it('lists the handles a choice question adds', () => {
    setup();
    expect(screen.getByText('Adds output handles: urgency.high, urgency.low')).toBeInTheDocument();
  });

  it('editing an option label emits the whole questions array with only that label changed', async () => {
    const onChange = setup();
    await userEvent.type(screen.getAllByLabelText('Label')[0]!, '!');
    const expected = structuredClone(config);
    expected.questions[0]!.criteria!.options[0]!.label = 'High!';
    expect(onChange).toHaveBeenLastCalledWith({ questions: expected.questions });
  });

  it('choice → noul drops criteria; noul → choice adds two options', async () => {
    const onChange = setup();
    const [first, second] = screen.getAllByLabelText('Type') as [HTMLElement, HTMLElement];
    await userEvent.selectOptions(first, 'noul');
    expect(onChange.mock.lastCall![0].questions[0]).toEqual({
      id: 'urgency',
      type: 'noul',
      instructions: 'How urgent?',
    });
    await userEvent.selectOptions(second, 'choice');
    expect(onChange.mock.lastCall![0].questions[1].criteria).toEqual({
      options: [
        { id: 'option1', label: '' },
        { id: 'option2', label: '' },
      ],
    });
  });

  it('adds a question with the smallest unused id', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Add question' }));
    const added = onChange.mock.lastCall![0].questions[2];
    expect(added).toEqual({
      id: 'question1',
      type: 'choice',
      instructions: '',
      criteria: {
        options: [
          { id: 'option1', label: '' },
          { id: 'option2', label: '' },
        ],
      },
    });
  });

  it('adds an option with the smallest unused id among siblings', async () => {
    const onChange = setup();
    const row = screen.getByRole('group', { name: 'Question 1' });
    await userEvent.click(within(row).getByRole('button', { name: 'Add option' }));
    expect(onChange.mock.lastCall![0].questions[0].criteria.options.at(-1)).toEqual({
      id: 'option1',
      label: '',
    });
  });

  it('edits scale points for a score question', async () => {
    const onChange = setup({
      ...config,
      questions: [
        {
          id: 's',
          type: 'score',
          instructions: '',
          criteria: { scale: [{ id: 'p1', label: 'One' }] },
        },
      ],
    });
    await userEvent.type(screen.getByLabelText('Label'), '!');
    expect(onChange.mock.lastCall![0].questions[0].criteria).toEqual({
      scale: [{ id: 'p1', label: 'One!' }],
    });
  });

  it('edits the model and state', () => {
    const onChange = setup();
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'm2' } });
    expect(onChange).toHaveBeenLastCalledWith({ model: 'm2' });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 's2' } });
    expect(onChange).toHaveBeenLastCalledWith({ state: 's2' });
  });

  it('edits a question id and its instructions', () => {
    const onChange = setup();
    fireEvent.change(screen.getAllByLabelText('Id')[0]!, { target: { value: 'prio' } });
    expect(onChange.mock.lastCall![0].questions[0].id).toBe('prio');
    fireEvent.change(screen.getAllByLabelText('Instructions')[0]!, { target: { value: 'Why?' } });
    expect(onChange.mock.lastCall![0].questions[0].instructions).toBe('Why?');
  });

  it('edits an option id and sets then clears its description', () => {
    const onChange = setup();
    fireEvent.change(screen.getAllByLabelText('Id')[1]!, { target: { value: 'hi' } });
    expect(onChange.mock.lastCall![0].questions[0].criteria.options[0].id).toBe('hi');
    fireEvent.change(screen.getAllByLabelText('Description')[0]!, { target: { value: 'd' } });
    expect(onChange.mock.lastCall![0].questions[0].criteria.options[0].description).toBe('d');
  });

  it('removes the description when it is emptied', () => {
    const onChange = setup({
      ...config,
      questions: [
        {
          id: 'q',
          type: 'choice',
          instructions: '',
          criteria: { options: [{ id: 'a', label: 'A', description: 'x' }] },
        },
      ],
    });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: '' } });
    expect(onChange.mock.lastCall![0].questions[0].criteria.options[0]).toEqual({
      id: 'a',
      label: 'A',
      description: undefined,
    });
  });

  it('shows no handle hint for a choice question without options', () => {
    setup({
      ...config,
      questions: [{ id: 'q', type: 'choice', instructions: '' }],
    });
    expect(screen.queryByText(/Adds output handles/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Add option' })).toBeInTheDocument();
  });

  it('switching to score starts with an empty scale, or keeps an existing one', () => {
    const onChange = setup({
      ...config,
      questions: [
        { id: 'a', type: 'noul', instructions: '' },
        {
          id: 'b',
          type: 'choice',
          instructions: '',
          criteria: { options: [], scale: [{ id: 'p1', label: 'One' }] },
        },
      ],
    });
    const [first, second] = screen.getAllByLabelText('Type') as [HTMLElement, HTMLElement];
    fireEvent.change(first, { target: { value: 'score' } });
    expect(onChange.mock.lastCall![0].questions[0].criteria).toEqual({ scale: [] });
    fireEvent.change(second, { target: { value: 'score' } });
    expect(onChange.mock.lastCall![0].questions[1].criteria).toEqual({
      scale: [{ id: 'p1', label: 'One' }],
    });
  });

  it('adds and edits scale points, including a score question with no criteria yet', async () => {
    const onChange = setup({
      ...config,
      questions: [{ id: 's', type: 'score', instructions: '' }],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add point' }));
    expect(onChange.mock.lastCall![0].questions[0].criteria).toEqual({
      scale: [{ id: 'point1', label: '' }],
    });
  });

  it('adds a scale point with the smallest unused id', async () => {
    const onChange = setup({
      ...config,
      questions: [
        {
          id: 's',
          type: 'score',
          instructions: '',
          criteria: { scale: [{ id: 'point1', label: 'One' }] },
        },
      ],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add point' }));
    expect(onChange.mock.lastCall![0].questions[0].criteria.scale.at(-1)).toEqual({
      id: 'point2',
      label: '',
    });
  });

  it('edits the id of a scale point', () => {
    const onChange = setup({
      ...config,
      questions: [
        {
          id: 's',
          type: 'score',
          instructions: '',
          criteria: { scale: [{ id: 'p1', label: 'One' }] },
        },
      ],
    });
    fireEvent.change(screen.getAllByLabelText('Id')[1]!, { target: { value: 'p9' } });
    expect(onChange.mock.lastCall![0].questions[0].criteria.scale[0].id).toBe('p9');
  });
});
