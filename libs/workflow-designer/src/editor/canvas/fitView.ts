/**
 * Fit-to-view padding that keeps the graph clear of the floating node palette (220px wide plus its
 * margin) on the left. The inspector card sits top right and is short until a node is selected, so
 * only a small margin is kept on that side.
 */
export const FIT_VIEW_OPTIONS = {
  padding: { top: '40px', right: '40px', bottom: '40px', left: '260px' },
} as const;
