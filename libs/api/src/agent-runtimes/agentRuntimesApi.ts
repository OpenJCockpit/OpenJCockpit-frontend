import type { AgentRuntimeDto as AgentRuntime } from '../generated/contract';
import { apiRequest, apiRequestVoid } from '../core/http';

export type { AgentRuntime };

/** The agent runtimes that registered with the platform, each with the outcome of its last heartbeat. */
export function listAgentRuntimes(signal?: AbortSignal): Promise<AgentRuntime[]> {
  return apiRequest('/api/agent-runtimes', {
    signal,
    errorMessage: 'Failed to load agent runtimes',
  });
}

/** Removes a runtime from the list. Only one that is down; it is listed again when it registers again. */
export function deleteAgentRuntime(runtimeId: string): Promise<void> {
  return apiRequestVoid(`/api/agent-runtimes/${encodeURIComponent(runtimeId)}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete agent runtime',
  });
}

/** Where the platform serves the federation manifest of a runtime's management frontend. */
export function agentRuntimeManifestUrl(runtimeId: string): string {
  return `/api/agent-runtimes/${encodeURIComponent(runtimeId)}/ui/mf-manifest.json`;
}
