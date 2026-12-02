import { apiRequest, apiRequestVoid } from '../core/http';
import type {
  GitConnectionCheckRequest,
  GitConnectionCheckResult,
  Project,
  ProjectAccountLink,
  ProjectAccountLinkRequest,
  ProjectGitCredentialDto,
  ProjectGitCredentialRequest,
  ProjectGitStatusDto,
  ProjectRequest,
} from '../types/types';

export function loadProjects(signal?: AbortSignal): Promise<Project[]> {
  return apiRequest('/api/projects', { signal, errorMessage: 'Failed to load projects' });
}

export function loadAllProjects(signal?: AbortSignal): Promise<Project[]> {
  return apiRequest('/api/projects/all', { signal, errorMessage: 'Failed to load projects' });
}

export function createProject(req: ProjectRequest): Promise<Project> {
  return apiRequest('/api/projects', {
    method: 'POST',
    body: req,
    errorMessage: 'Failed to create project',
  });
}

export function updateProject(id: string, req: ProjectRequest): Promise<Project> {
  return apiRequest(`/api/projects/${id}`, {
    method: 'PUT',
    body: req,
    errorMessage: 'Failed to update project',
  });
}

export function activateProject(id: string): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/activate`, {
    method: 'PATCH',
    errorMessage: 'Failed to activate project',
  });
}

export function deactivateProject(id: string): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/deactivate`, {
    method: 'PATCH',
    errorMessage: 'Failed to deactivate project',
  });
}

export function patchNewProject(id: string, newProject: number): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/new-project`, {
    method: 'PATCH',
    body: { newProject },
    errorMessage: 'Failed to update new-project flag',
  });
}

export function getGitCredentials(id: string): Promise<ProjectGitCredentialDto> {
  return apiRequest(`/api/projects/${id}/git-credentials`, {
    errorMessage: 'Failed to load git credentials',
  });
}

export function saveGitCredentials(id: string, req: ProjectGitCredentialRequest): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/git-credentials`, {
    method: 'POST',
    body: req,
    errorMessage: 'Failed to save git credentials',
  });
}

export function deleteGitCredentials(id: string): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/git-credentials`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete git credentials',
  });
}

export function listProjectAccountLinks(
  id: string,
  signal?: AbortSignal,
): Promise<ProjectAccountLink[]> {
  return apiRequest(`/api/projects/${id}/account-links`, {
    signal,
    errorMessage: 'Failed to load linked accounts',
  });
}

export function assignProjectAccount(
  id: string,
  req: ProjectAccountLinkRequest,
): Promise<ProjectAccountLink> {
  return apiRequest(`/api/projects/${id}/account-links`, {
    method: 'POST',
    body: req,
    errorMessage: 'Failed to link account',
  });
}

export function revokeProjectAccount(id: string, accountId: string): Promise<void> {
  return apiRequestVoid(`/api/projects/${id}/account-links/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
    errorMessage: 'Failed to remove linked account',
  });
}

export function triggerGitCheck(id: string): Promise<ProjectGitStatusDto> {
  return apiRequest(`/api/projects/${id}/git-check`, {
    method: 'POST',
    errorMessage: 'Failed to trigger git check',
  });
}

export function getGitStatus(id: string): Promise<ProjectGitStatusDto> {
  return apiRequest(`/api/projects/${id}/git-status`, {
    errorMessage: 'Failed to get git status',
  });
}

/**
 * Tests a Git URL and credentials before any project exists. Nothing is persisted. Admin only;
 * the secret is sent for this call only. `warnings` lists non-blocking findings about the host
 * (`host_loopback`, `host_link_local`, `host_private`).
 */
export function checkGitConnection(
  req: GitConnectionCheckRequest,
  signal?: AbortSignal,
): Promise<GitConnectionCheckResult> {
  return apiRequest('/api/projects/git-check', {
    method: 'POST',
    body: req,
    signal,
    errorMessage: 'Failed to check git connection',
  });
}
