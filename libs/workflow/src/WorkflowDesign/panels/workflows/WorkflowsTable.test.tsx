import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WorkflowDefinition } from '@openjcockpit/api';
import { render } from '../../../testUtils/render';
import { WorkflowsTable } from './WorkflowsTable';

const base = { name: 'Flow', projectName: 'P', status: 'ACTIVE' } as WorkflowDefinition;

describe('WorkflowsTable', () => {
  it('flags only the workflows whose graph conversion needs attention', () => {
    render(
      <WorkflowsTable
        items={[
          { ...base, id: 'a', graphStatus: 'NEEDS_ATTENTION' },
          { ...base, id: 'b', graphStatus: 'CONVERTED' },
        ]}
        groupName={() => ''}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/Needs attention/)).toHaveLength(1);
  });
});
