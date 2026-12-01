export interface ToolDef {
  id: string;
  label: string;
  description?: string;
  parameters: {
    name: string;
    type: 'string' | 'number' | 'boolean' | 'json';
    required?: boolean;
  }[];
}

export const builtInTools: ToolDef[] = [
  {
    id: 'search_kb',
    label: 'Search knowledge base',
    description: 'Searches the knowledge base and returns matching articles.',
    parameters: [{ name: 'query', type: 'string', required: true }],
  },
];

export function getTool(id: string): ToolDef | undefined {
  return builtInTools.find((t) => t.id === id);
}
