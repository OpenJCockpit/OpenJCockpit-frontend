import { useState, type ReactNode } from 'react';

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
      className={`card card--${side} ${className}`}
      aria-label={label}
      data-collapsed={collapsed}
    >
      <div className="card__header">
        <span className="card__title" onClick={() => setCollapsed((c) => !c)}>
          {label}
        </span>
        <button
          type="button"
          className="card__toggle"
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${label.toLowerCase()}`}
          onClick={() => setCollapsed((c) => !c)}
        >
          <svg
            className="card__chevron"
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
      <div className="card__body" hidden={collapsed}>
        {children}
      </div>
    </aside>
  );
}
