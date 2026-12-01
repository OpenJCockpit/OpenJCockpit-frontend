function smallestUnused(existing: Iterable<string>, make: (n: number) => string): string {
  const taken = new Set(existing);
  let n = 1;
  while (taken.has(make(n))) n++;
  return make(n);
}

export function nextNodeId(type: string, existing: Iterable<string>): string {
  return smallestUnused(existing, (n) => `${type}${n}`);
}

export function nextEdgeId(existing: Iterable<string>): string {
  return smallestUnused(existing, (n) => `e${n}`);
}

export function newWorkflowId(): string {
  return `wf_${Math.random().toString(36).slice(2, 10)}`;
}
