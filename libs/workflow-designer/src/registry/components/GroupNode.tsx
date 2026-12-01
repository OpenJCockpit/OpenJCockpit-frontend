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
import styles from './GroupNode.module.scss';

import { MIN_GROUP_SIZE, type AnnotationFlowNode } from '@openjcockpit/workflow-designer-core';
import { NodeActionsContext } from '../issues';
import { useEnterToEdit } from './useEnterToEdit';
import { useTranslation } from '@openjcockpit/i18n';

/** A titled, translucent rectangle drawn behind its members. Visual only: it changes nothing about the workflow. */
function GroupNodeImpl({ id, data, selected }: NodeProps<AnnotationFlowNode>) {
  const { t } = useTranslation('workflowDesigner');
  const actions = useContext(NodeActionsContext);
  const annotation = data.annotation;
  const title = annotation.kind === 'group' ? annotation.title : '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    input.current?.focus();
    input.current?.select();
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
    <div ref={root} className={styles.group} data-color={annotation.color}>
      <NodeResizer minWidth={MIN_GROUP_SIZE.w} minHeight={MIN_GROUP_SIZE.h} isVisible={selected} />
      {editing ? (
        <input
          ref={input}
          className={`${styles.editor} nodrag nopan`}
          aria-label={t('group.title')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
        />
      ) : (
        <div className={styles.title} onDoubleClick={start}>
          {title === '' ? t('group.untitled') : title}
        </div>
      )}
    </div>
  );
}

export const GroupNode = memo(GroupNodeImpl);
