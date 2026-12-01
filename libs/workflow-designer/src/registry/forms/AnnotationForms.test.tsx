import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { EditorAnnotation } from '@openjcockpit/workflow-designer-core';
import { GroupForm, NoteForm } from './AnnotationForms';

const note: EditorAnnotation = { id: 'a', kind: 'note', text: 'hello', color: 'yellow' };
const group: EditorAnnotation = { id: 'g', kind: 'group', title: 'Phase', color: 'blue' };

describe('NoteForm', () => {
  it('edits the text', () => {
    const onChange = vi.fn();
    render(<NoteForm annotation={note} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Text'), { target: { value: 'changed' } });
    expect(onChange).toHaveBeenCalledWith({ text: 'changed' });
  });

  it('picks a colour and marks the current one', async () => {
    const onChange = vi.fn();
    render(<NoteForm annotation={note} onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'yellow' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'pink' })).not.toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'pink' }));
    expect(onChange).toHaveBeenCalledWith({ color: 'pink' });
  });

  it('renders nothing for a group annotation', () => {
    const { container } = render(<NoteForm annotation={group} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('GroupForm', () => {
  it('edits the title', () => {
    const onChange = vi.fn();
    render(<GroupForm annotation={group} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Next' } });
    expect(onChange).toHaveBeenCalledWith({ title: 'Next' });
  });

  it('picks a colour', async () => {
    const onChange = vi.fn();
    render(<GroupForm annotation={group} onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'blue' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'green' }));
    expect(onChange).toHaveBeenCalledWith({ color: 'green' });
  });

  it('renders nothing for a note annotation', () => {
    const { container } = render(<GroupForm annotation={note} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
