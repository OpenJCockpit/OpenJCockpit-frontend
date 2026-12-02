import { type Rec, findBy, nextId } from '../store';
import { add, id0, str } from './router';
import { byProject, interview, interviews, specs, templates } from './state';

// The mock assistant answers at once, like ai-control-service's demo mode: no ASSESSING or GENERATING wait.
const interviewsPath = '/projects/:id/discovery/interviews';

add('GET', interviewsPath, ({ p }) => byProject(interviews, id0(p)));
add('GET', `${interviewsPath}/:interviewId`, ({ p }) => interview(id0(p), str(p[1])));
add('POST', interviewsPath, ({ p, body }) => {
  const template = findBy(templates, 'id', str(body.templateId), 'Template');
  const questions = template.questions as Rec[];
  const projectId = id0(p);
  byProject(interviews, projectId);
  const created: Rec = {
    id: nextId('ct-interview'),
    projectId,
    templateId: template.id,
    kind: template.kind,
    title: str(body.featureRequest, str(template.name)),
    status: 'ACTIVE',
    answers: [],
    questionIndex: 0,
    followUps: 0,
    currentQuestion: str(questions[0]?.text),
  };
  interviews.push(created);
  return created;
});
add('POST', `${interviewsPath}/:interviewId/answers`, ({ p, body }) => {
  const current = interview(id0(p), str(p[1]));
  const template = findBy(templates, 'id', str(current.templateId), 'Template');
  const questions = template.questions as Rec[];
  const answers = current.answers as Rec[];
  const asked = questions[current.questionIndex as number];
  answers.push({ questionId: asked?.id, question: asked?.text, answer: str(body.answer) });
  const next = (current.questionIndex as number) + 1;
  current.questionIndex = next;
  current.currentQuestion = str(questions[next]?.text);
  if (next >= questions.length) current.status = 'COMPLETE';
  return current;
});
add('POST', `${interviewsPath}/:interviewId/generate`, ({ p }) => {
  const current = interview(id0(p), str(p[1]));
  const own = byProject(specs, id0(p));
  specs.push({
    id: nextId('ct-spec'),
    ordinal: own.length + 1,
    projectId: current.projectId,
    title: str(current.title),
    slug: nextId('spec'),
    status: 'DRAFT',
    body: '# Generated specification\n\n- [ ] First criterion\n- [ ] Second criterion\n',
    dependsOn: [],
    interviewId: current.id,
  });
  current.status = 'GENERATED';
  return current;
});
