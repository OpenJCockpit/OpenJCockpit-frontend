import { type Rec, findBy, nextId } from '../store';
import { SEED_ANSWERS, SEED_SPECS, initialSpecTemplates, initialTemplates } from './seedData';

export const templates: Rec[] = initialTemplates;
export const specTemplates: Rec[] = initialSpecTemplates;
export const interviews: Rec[] = [];
export const specs: Rec[] = [];

const seeded = new Set<string>();

/** Fills a project, on first use, with interviews and specs in every status, so every page has something to show. */
function seedProject(projectId: string) {
  if (seeded.has(projectId)) return;
  seeded.add(projectId);
  const ids = new Map<string, string>();
  const kickoffInterviewId = nextId('ct-interview');
  for (const seed of SEED_SPECS) ids.set(seed.key, nextId('ct-spec'));
  SEED_SPECS.forEach((seed, index) => {
    const folder = `${String(index + 1).padStart(3, '0')}-${seed.key}`;
    const published = seed.status !== 'DRAFT';
    specs.push({
      id: ids.get(seed.key),
      ordinal: index + 1,
      projectId,
      title: seed.title,
      slug: seed.key,
      status: seed.status,
      body: seed.body,
      dependsOn: seed.dependsOn.map((d) => ids.get(d) ?? d),
      specFile: published ? `${folder}/spec.md` : undefined,
      branch: published ? `spec/${folder}` : undefined,
      pullRequestUrl: published
        ? `https://github.com/example/demo/compare/main...spec/${folder}?expand=1`
        : undefined,
      interviewId: kickoffInterviewId,
    });
  });
  interviews.push(
    {
      id: kickoffInterviewId,
      projectId,
      templateId: 'tpl-project',
      kind: 'PROJECT',
      title: 'Field service app kick-off',
      status: 'GENERATED',
      answers: SEED_ANSWERS.map(([questionId, question, answer]) => ({
        questionId,
        question,
        answer,
      })),
      questionIndex: 4,
      followUps: 1,
      currentQuestion: '',
    },
    {
      id: nextId('ct-interview'),
      projectId,
      templateId: 'tpl-feature',
      kind: 'FEATURE',
      title: 'Photo attachments',
      status: 'COMPLETE',
      answers: [
        {
          questionId: 'behaviour',
          question: 'Describe the behaviour the feature should have.',
          answer: 'Technicians attach photos to a work order.',
        },
        {
          questionId: 'acceptance',
          question: 'How will we know it works? List acceptance criteria.',
          answer: 'Up to 10 photos; each under 5 MB.',
        },
      ],
      questionIndex: 3,
      followUps: 0,
      currentQuestion: '',
    },
    {
      id: nextId('ct-interview'),
      projectId,
      templateId: 'tpl-feature',
      kind: 'FEATURE',
      title: 'Customer signature on completion',
      status: 'ACTIVE',
      answers: [
        {
          questionId: 'behaviour',
          question: 'Describe the behaviour the feature should have.',
          answer: 'The customer signs on the technician device.',
        },
      ],
      questionIndex: 1,
      followUps: 0,
      currentQuestion: 'How will we know it works? List acceptance criteria.',
    },
  );
}

/** A spec is ready when it is approved and every dependency exists and is done. */
export const isReady = (s: Rec, own: Rec[]) =>
  s.status === 'APPROVED' &&
  (s.dependsOn as string[]).every((d) => own.find((o) => o.id === d)?.status === 'DONE');

export const byProject = (list: Rec[], projectId: string) => {
  seedProject(projectId);
  return list.filter((e) => e.projectId === projectId);
};
export const interview = (projectId: string, id: string) =>
  findBy(byProject(interviews, projectId), 'id', id, 'Interview');
export const spec = (projectId: string, id: string) =>
  findBy(byProject(specs, projectId), 'id', id, 'Spec');
