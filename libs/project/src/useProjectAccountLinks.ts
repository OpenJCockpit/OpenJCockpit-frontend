import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignProjectAccount,
  listProjectAccountLinks,
  revokeProjectAccount,
} from '@openjcockpit/api';
import type { ProjectAccountLink, ProjectAccountLinkRequest } from '@openjcockpit/api';

const accountLinksQueryKey = (projectId: string) => ['project-account-links', projectId] as const;

/** The IAM accounts linked to one project, with the admin actions that change them. */
export function useProjectAccountLinks(projectId: string) {
  const client = useQueryClient();
  const queryKey = accountLinksQueryKey(projectId);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => listProjectAccountLinks(projectId, signal),
  });

  const updateLinks = (update: (links: ProjectAccountLink[]) => ProjectAccountLink[]) =>
    client.setQueryData<ProjectAccountLink[]>(queryKey, (links = []) => update(links));

  const assign = useMutation({
    mutationFn: (request: ProjectAccountLinkRequest) => assignProjectAccount(projectId, request),
    onSuccess: (link) => updateLinks((links) => [...links, link]),
  });

  const revoke = useMutation({
    mutationFn: (accountId: string) => revokeProjectAccount(projectId, accountId),
    onSuccess: (_, accountId) =>
      updateLinks((links) => links.filter((link) => link.accountId !== accountId)),
  });

  return {
    links: query.data ?? [],
    loading: query.isPending,
    loadError: query.error,
    assign,
    revoke,
  };
}
