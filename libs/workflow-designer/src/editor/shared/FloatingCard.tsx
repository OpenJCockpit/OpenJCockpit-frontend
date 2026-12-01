import { useState, type ReactNode } from 'react';
import styles from './FloatingCard.module.scss';

interface Props {
  className: string;
  label: string;
  side: 'left' | 'right';
  children: ReactNode;
}

/** A card floating over the canvas whose body can be collapsed to just its header. */
export default function FloatingCard({ className, label, side, children }: Props) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`${styles.card} ${side === 'left' ? styles.left : styles.right} ${className}`}
      aria-label={label}
      data-collapsed={collapsed}
    >
      <div className={styles.header}>
        <span className={styles.title} onClick={() => setCollapsed((c) => !c)}>
          {label}
        </span>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${label.toLowerCase()}`}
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
