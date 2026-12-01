export interface RetrievalSourceDef {
  id: string;
  label: string;
  description?: string;
}

export const builtInRetrievalSources: RetrievalSourceDef[] = [
  { id: 'knowledge_base', label: 'Knowledge base' },
];

export function getRetrievalSource(id: string): RetrievalSourceDef | undefined {
  return builtInRetrievalSources.find((s) => s.id === id);
}
