import { add, id0, str } from './router';
import { byProject, isReady, spec, specs } from './state';

const discovery = '/projects/:id/discovery';

add('GET', `${discovery}/specs`, ({ p }) => byProject(specs, id0(p)));
add('POST', `${discovery}/specs/:specId/approve`, ({ p }) => {
  const current = spec(id0(p), str(p[1]));
  const folder = `${String(current.ordinal).padStart(3, '0')}-${str(current.slug)}`;
  return Object.assign(current, {
    status: 'APPROVED',
    specFile: `${folder}/spec.md`,
    branch: `spec/${folder}`,
    pullRequestUrl: `https://github.com/example/demo/compare/main...spec/${folder}?expand=1`,
  });
});
add('GET', `${discovery}/graph`, ({ p }) => {
  const own = byProject(specs, id0(p));
  return {
    nodes: own.map((s) => ({
      id: s.id,
      title: s.title,
      status: s.status,
      dependsOn: s.dependsOn,
      ready: isReady(s, own),
    })),
    topologicalOrder: own.map((s) => s.id),
  };
});
add('GET', `${discovery}/dispatch-proposal`, ({ p }) => {
  const own = byProject(specs, id0(p));
  return own
    .filter((s) => isReady(s, own))
    .map((s) => ({
      specId: s.id,
      title: s.title,
      specFile: s.specFile,
      priority: 50,
      reason: 'Deterministic default',
    }));
});
add('POST', `${discovery}/dispatch`, ({ p }) => {
  const own = byProject(specs, id0(p));
  const outcomes = [];
  for (const s of own.filter((candidate) => isReady(candidate, own))) {
    // The webhooks spec simulates a branch that is not merged yet: dispatch stops there.
    if (s.slug === 'webhooks') {
      outcomes.push({
        specId: s.id,
        result: 'NOT_ON_BASE_BRANCH',
        message: `specs/${str(s.specFile)} is not on the base branch yet: merge branch ${str(s.branch)} first`,
      });
      break;
    }
    s.status = 'DISPATCHED';
    s.queueItemId = `queue-${str(s.id)}`;
    outcomes.push({ specId: s.id, result: 'QUEUED', queueItemId: s.queueItemId });
  }
  return outcomes;
});
