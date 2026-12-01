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

import { MIN_GROUP_SIZE, type AnnotationFlowNode } from '@openjcockpit/workflow-designer-core';
import { NodeActionsContext } from '../issues';
import { useEnterToEdit } from './useEnterToEdit';

/** A titled, translucent rectangle drawn behind its members. Visual only: it changes nothing about the workflow. */
function GroupNodeImpl({ id, data, selected }: NodeProps<AnnotationFlowNode>) {
  const actions = useContext(NodeActionsContext);
  const annotation = data.annotation;
  const title = annotation.kind === 'group' ? annotation.title : '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  const start = useCallback(() => {
    if (!actions) return;
    setDraft(title);
    setEditing(true);
  }, [actions, title]);
  useEnterToEdit(root, !editing, start);

  const commit = () => {
    setEditing(false);
    if (draft !== title) actions?.updateAnnotation(id, { title: draft });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') commit();
    else if (e.key === 'Escape') {
      e.stopPropagation();
      setDraft(title);
      setEditing(false);
    }
  };

  return (
    <div ref={root} className={`group-box group-box--${annotation.color}`}>
      <NodeResizer minWidth={MIN_GROUP_SIZE.w} minHeight={MIN_GROUP_SIZE.h} isVisible={selected} />
      {editing ? (
        <input
          ref={input}
          className="group-box__editor nodrag nopan"
          aria-label="Group title"
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
        />
      ) : (
        <div className="group-box__title" onDoubleClick={start}>
          {title === '' ? 'Untitled group' : title}
        </div>
      )}
    </div>
  );
}

export const GroupNode = memo(GroupNodeImpl);
