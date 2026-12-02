import { apiRequest, apiRequestVoid } from '../core/http';
import type {
  ControlTowerCreateInterview,
  ControlTowerCreateSpecTemplate,
  ControlTowerCreateTemplate,
  ControlTowerDispatchOutcome,
  ControlTowerGraph,
  ControlTowerInterview,
  ControlTowerQueueCandidate,
  ControlTowerSpec,
  ControlTowerSpecGenerationRequest,
  ControlTowerSpecTemplate,
  ControlTowerTemplate,
} from './controltowerTypes';

// ControlTower runs inside ai-control-service: interview templates are global, everything else belongs to a
// Cockpit project (`/api/projects/{projectId}/discovery/...`, behind the project access check).

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

function request<T>(
  path: string,
  method: Method,
  errorMessage: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return apiRequest(`/api${path}`, { method, body, signal, errorMessage });
}

function id(value: string): string {
  return encodeURIComponent(value);
}

function discovery(projectId: string, suffix: string): string {
  return `/projects/${id(projectId)}/discovery${suffix}`;
}

// --- Templates ---

export function listControlTowerTemplates(signal?: AbortSignal): Promise<ControlTowerTemplate[]> {
  return request(
    '/discovery-templates',
    'GET',
    'Failed to load the interview templates',
    undefined,
    signal,
  );
}

export function createControlTowerTemplate(
  body: ControlTowerCreateTemplate,
): Promise<ControlTowerTemplate> {
  return request('/discovery-templates', 'POST', 'Failed to save the interview template', body);
}

export function updateControlTowerTemplate(
  templateId: string,
  body: ControlTowerCreateTemplate,
): Promise<ControlTowerTemplate> {
  return request(
    `/discovery-templates/${id(templateId)}`,
    'PUT',
    'Failed to save the interview template',
    body,
  );
}

export function deleteControlTowerTemplate(templateId: string): Promise<void> {
  return apiRequestVoid(`/api/discovery-templates/${id(templateId)}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete the interview template',
  });
}

export function listControlTowerSpecTemplates(
  signal?: AbortSignal,
): Promise<ControlTowerSpecTemplate[]> {
  return request(
    '/discovery-spec-templates',
    'GET',
    'Failed to load the spec templates',
    undefined,
    signal,
  );
}

export function createControlTowerSpecTemplate(
  body: ControlTowerCreateSpecTemplate,
): Promise<ControlTowerSpecTemplate> {
  return request('/discovery-spec-templates', 'POST', 'Failed to save the spec template', body);
}

// --- Interviews ---

export function listControlTowerInterviews(
  projectId: string,
  signal?: AbortSignal,
): Promise<ControlTowerInterview[]> {
  return request(
    discovery(projectId, '/interviews'),
    'GET',
    'Failed to load the interviews',
    undefined,
    signal,
  );
}

/** Also picks up the result of a finished assistant run while the interview is ASSESSING or GENERATING. */
export function getControlTowerInterview(
  projectId: string,
  interviewId: string,
  signal?: AbortSignal,
): Promise<ControlTowerInterview> {
  return request(
    discovery(projectId, `/interviews/${id(interviewId)}`),
    'GET',
    'Failed to load the interview',
    undefined,
    signal,
  );
}

export function startControlTowerInterview(
  projectId: string,
  body: ControlTowerCreateInterview,
): Promise<ControlTowerInterview> {
  return request(
    discovery(projectId, '/interviews'),
    'POST',
    'Failed to start the interview',
    body,
  );
}

/** Answers ACTIVE with the next (follow-up) question, COMPLETE, or ASSESSING while an assistant run assesses. */
export function answerControlTowerInterview(
  projectId: string,
  interviewId: string,
  answer: string,
): Promise<ControlTowerInterview> {
  return request(
    discovery(projectId, `/interviews/${id(interviewId)}/answers`),
    'POST',
    'Failed to send the answer',
    { answer },
  );
}

/** Answers the interview: GENERATED once the specs exist, or GENERATING while an assistant run decomposes it. */
export function generateControlTowerSpecs(
  projectId: string,
  interviewId: string,
  body?: ControlTowerSpecGenerationRequest,
): Promise<ControlTowerInterview> {
  return request(
    discovery(projectId, `/interviews/${id(interviewId)}/generate`),
    'POST',
    'Failed to generate the specifications',
    body,
  );
}

// --- Specifications and graph ---

export function listControlTowerSpecs(
  projectId: string,
  signal?: AbortSignal,
): Promise<ControlTowerSpec[]> {
  return request(
    discovery(projectId, '/specs'),
    'GET',
    'Failed to load the specifications',
    undefined,
    signal,
  );
}

/** Pushes the spec to its own branch `spec/NNN-slug`; a policy denial answers 403 with its reasons. */
export function approveControlTowerSpec(
  projectId: string,
  specId: string,
): Promise<ControlTowerSpec> {
  return request(
    discovery(projectId, `/specs/${id(specId)}/approve`),
    'POST',
    'Failed to approve the spec',
  );
}

export function getControlTowerGraph(
  projectId: string,
  signal?: AbortSignal,
): Promise<ControlTowerGraph> {
  return request(
    discovery(projectId, '/graph'),
    'GET',
    'Failed to load the dependency graph',
    undefined,
    signal,
  );
}

// --- Dispatch to the spec queue ---

export function getControlTowerQueueProposal(
  projectId: string,
  signal?: AbortSignal,
): Promise<ControlTowerQueueCandidate[]> {
  return request(
    discovery(projectId, '/dispatch-proposal'),
    'GET',
    'Failed to load the dispatch queue',
    undefined,
    signal,
  );
}

export function dispatchControlTowerSpecs(
  projectId: string,
  workflowId: string,
): Promise<ControlTowerDispatchOutcome[]> {
  return request(discovery(projectId, '/dispatch'), 'POST', 'Failed to dispatch', { workflowId });
}
