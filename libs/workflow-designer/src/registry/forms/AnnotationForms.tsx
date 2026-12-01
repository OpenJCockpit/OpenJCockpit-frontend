import { useId } from 'react';

import { ANNOTATION_COLORS } from '@openjcockpit/workflow-designer-core';
import type { AnnotationFormProps } from '../types';

function ColorField({
  value,
  onChange,
}: {
  value: string;
  onChange(color: (typeof ANNOTATION_COLORS)[number]): void;
}) {
  const name = useId();
  return (
    <div className="field">
      <span id={`${name}-label`}>Colour</span>
      <div role="radiogroup" aria-labelledby={`${name}-label`} className="swatches">
        {ANNOTATION_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={value === color}
            aria-label={color}
            title={color}
            className={`swatch swatch--${color}`}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </div>
  );
}

export function NoteForm({ annotation, onChange }: AnnotationFormProps) {
  const id = useId();
  if (annotation.kind !== 'note') return null;
  return (
    <>
      <div className="field">
        <label htmlFor={id}>Text</label>
        <textarea
          id={id}
          rows={6}
          value={annotation.text}
          onChange={(e) => onChange({ text: e.target.value })}
        />
        <div className="field-hint">
          Notes are documentation only. They are saved with the workflow but never run.
        </div>
      </div>
      <ColorField value={annotation.color} onChange={(color) => onChange({ color })} />
    </>
  );
}

export function GroupForm({ annotation, onChange }: AnnotationFormProps) {
  const id = useId();
  if (annotation.kind !== 'group') return null;
  return (
    <>
      <div className="field">
        <label htmlFor={id}>Title</label>
        <input
          id={id}
          type="text"
          value={annotation.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <div className="field-hint">Groups are visual only. Dragging one moves its members.</div>
      </div>
      <ColorField value={annotation.color} onChange={(color) => onChange({ color })} />
    </>
  );
}
