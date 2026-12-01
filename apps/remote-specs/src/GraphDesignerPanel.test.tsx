import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GraphDesignerPanel from './GraphDesignerPanel';

const created = vi.hoisted(() => ({ count: 0 }));

vi.mock('@openjcockpit/workflow', () => ({
  useGraphCatalog: () => ({ agents: [{ ref: 'local:a', label: 'A' }], skills: [] }),
}));
vi.mock('@openjcockpit/workflow-designer', () => ({
  createWorkflowStore: () => ({ id: ++created.count }),
  WithWorkflowDesignerTranslations: ({ children }: { children: ReactNode }) => children,
  WorkflowDesigner: (props: { store: { id: number }; catalog: { agents: unknown[] } }) => (
    <p>
      designer store {props.store.id} with {props.catalog.agents.length} agent
    </p>
  ),
}));

describe('GraphDesignerPanel', () => {
  it('shows the designer with the catalog and keeps its draft when reopened', () => {
    const first = render(<GraphDesignerPanel />);
    expect(screen.getByText('designer store 1 with 1 agent')).toBeInTheDocument();
    first.unmount();
    render(<GraphDesignerPanel />);
    expect(screen.getByText('designer store 1 with 1 agent')).toBeInTheDocument();
    expect(created.count).toBe(1);
  });
});
