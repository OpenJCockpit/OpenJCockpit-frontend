import { render, screen, within } from '@testing-library/react';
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
});
