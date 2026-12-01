import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import styles from './NoteNode.module.scss';

import { MIN_NOTE_SIZE, type AnnotationFlowNode } from '@openjcockpit/workflow-designer-core';
import { NodeActionsContext } from '../issues';
import { useEnterToEdit } from './useEnterToEdit';

/** A sticky note. No handles, so it can never be connected. Double-click (or Enter, from the node itself) edits the text in place. */
function NoteNodeImpl({ id, data, selected }: NodeProps<AnnotationFlowNode>) {
  const actions = useContext(NodeActionsContext);
  const annotation = data.annotation;
  const text = annotation.kind === 'note' ? annotation.text : '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) area.current?.focus();
  }, [editing]);

  const start = useCallback(() => {
    if (!actions) return;
    setDraft(text);
    setEditing(true);
  }, [actions, text]);
  useEnterToEdit(root, !editing, start);

  const commit = () => {
    setEditing(false);
    if (draft !== text) actions?.updateAnnotation(id, { text: draft });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      commit();
    }
  };

  return (
    <div
      ref={root}
      className={styles.note}
      data-color={annotation.color}
      data-annotation="note"
      data-empty={text === '' || undefined}
      tabIndex={-1}
      onDoubleClick={start}
    >
      <NodeResizer minWidth={MIN_NOTE_SIZE.w} minHeight={MIN_NOTE_SIZE.h} isVisible={selected} />
      {editing ? (
        <textarea
          ref={area}
          className={`${styles.editor} nodrag nowheel nopan`}
          aria-label="Note text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
        />
      ) : (
        <div className={styles.text}>{text === '' ? 'Double-click to write a note' : text}</div>
      )}
    </div>
  );
}

export const NoteNode = memo(NoteNodeImpl);
