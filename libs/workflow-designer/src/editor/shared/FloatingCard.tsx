import { useState, type ReactNode } from 'react';
import styles from './FloatingCard.module.scss';
import { useTranslation } from '@openjcockpit/i18n';

interface Props {
  className: string;
  label: string;
  side: 'left' | 'right';
  children: ReactNode;
}

/** A card floating over the canvas whose body can be collapsed to just its header. */
export default function FloatingCard({ className, label, side, children }: Props) {
  const { t } = useTranslation('workflowDesigner');
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`${styles.card} ${side === 'left' ? styles.left : styles.right} ${className}`}
      aria-label={label}
      data-collapsed={collapsed}
    >
      <div className={styles.header}>
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- mouse shortcut for the toggle button next to it, which is the keyboard path */}
        <span className={styles.title} onClick={() => setCollapsed((c) => !c)}>
          {label}
        </span>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!collapsed}
          aria-label={t(collapsed ? 'floatingCard.expand' : 'floatingCard.collapse', {
            label: label.toLowerCase(),
          })}
          onClick={() => setCollapsed((c) => !c)}
        >
          <svg
            className={styles.chevron}
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>
      <div className={styles.body} hidden={collapsed}>
        {children}
      </div>
    </aside>
  );
}
