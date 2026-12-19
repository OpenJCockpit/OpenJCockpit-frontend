import { MockError, notFound } from '../store';
import { del, get } from './router';

// `main` is whatever runs at AGENT_RUNTIME_URL (vite.config.ts), for example an agent runtime with profile `dev`.
const started = new Date().toISOString();
let runtimes = [
  { id: 'main', name: 'Agent runtime', status: 'UP', registeredAt: started, lastHeartbeatAt: '' },
  {
    id: 'batch',
    name: 'Batch runtime',
    status: 'DOWN',
    registeredAt: '2026-12-01T08:00:00Z',
    lastHeartbeatAt: '2026-12-15T17:30:00Z',
  },
];

get('/api/agent-runtimes', () =>
  runtimes.map((runtime) =>
    runtime.status === 'UP' ? { ...runtime, lastHeartbeatAt: new Date().toISOString() } : runtime,
  ),
);
del('/api/agent-runtimes/:id', ({ p }) => {
  const runtime = runtimes.find(({ id }) => id === p[0]);
  if (!runtime) throw notFound('Agent runtime');
  if (runtime.status === 'UP') throw new MockError(409, 'CONFLICT', 'The agent runtime is up');
  runtimes = runtimes.filter((other) => other !== runtime);
  return {};
});
