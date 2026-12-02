import { MockError, findBy, nextId, remove, upsert } from '../store';
import { add, id0 } from './router';
import { specTemplates, templates } from './state';

add('GET', '/discovery-templates', () => templates);
add('POST', '/discovery-templates', ({ body }) => {
  const created = { ...body, id: nextId('tpl') };
  templates.push(created);
  return created;
});
add('PUT', '/discovery-templates/:id', ({ p, body }) => {
  const current = findBy(templates, 'id', id0(p), 'Template');
  if (current.builtIn)
    throw new MockError(409, 'TEMPLATE_BUILT_IN', 'Built-in templates cannot be changed');
  return upsert(templates, 'id', id0(p), { ...body, id: id0(p), builtIn: false });
});
add('DELETE', '/discovery-templates/:id', ({ p }) => {
  const current = findBy(templates, 'id', id0(p), 'Template');
  if (current.builtIn)
    throw new MockError(409, 'TEMPLATE_BUILT_IN', 'Built-in templates cannot be deleted');
  remove(templates, 'id', id0(p), 'Template');
  return null;
});
add('GET', '/discovery-spec-templates', () => specTemplates);
add('POST', '/discovery-spec-templates', ({ body }) => {
  const created = { ...body, id: nextId('spec-tpl'), defaultTemplate: false, builtIn: false };
  specTemplates.push(created);
  return created;
});
