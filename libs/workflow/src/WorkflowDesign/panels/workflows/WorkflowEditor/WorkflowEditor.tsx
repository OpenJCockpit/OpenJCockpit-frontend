import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  candidateOrbTargets,
  getWorkflowGraph,
  graphAgentNodes,
  queryKeys,
} from '@openjcockpit/api';
import type { AgentDefinition, WorkflowDefinition, WorkflowGroup } from '@openjcockpit/api';
import { useTranslation } from '@openjcockpit/i18n';
import { orbAnchorOptions } from '../../../utils';
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
  fieldHintClass,
} from '@openjcockpit/ui';
import { EditorForm } from '../../shared/EditorForm';
import { OrbEditor } from './OrbEditor';
import type { WorkflowDraft } from './OrbEditor';

interface WorkflowEditorProps {
  isNew: boolean;
  form: WorkflowDraft;
  setForm: Dispatch<SetStateAction<WorkflowDraft>>;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  groups: WorkflowGroup[];
  items: WorkflowDefinition[];
  availableAgents: AgentDefinition[];
  orbError: string | null;
  saveError: string | null;
}

export function WorkflowEditor({
  isNew,
  form,
  setForm,
  saving,
  onSave,
  onCancel,
  groups,
  items,
  availableAgents,
  orbError,
  saveError,
}: WorkflowEditorProps) {
  const { t } = useTranslation('workflow');
  const { t: tApi } = useTranslation('api');
  const orbCandidates = candidateOrbTargets(form, items, groups);
  // Orbs anchor to agent nodes of the saved graph; a workflow that is not saved yet has none to offer.
  const { data: graph } = useQuery({
    queryKey: queryKeys.workflowGraph(form.id),
    queryFn: () => getWorkflowGraph(form.id),
    enabled: !isNew && form.id !== '',
    retry: false,
  });
  const anchors = useMemo(
    () => orbAnchorOptions(graphAgentNodes(graph), availableAgents, tApi),
    [graph, availableAgents, tApi],
  );

  return (
    <EditorForm
      title={isNew ? t('workflowEditor.new') : t('workflowEditor.edit')}
      saving={saving}
      onSave={onSave}
      onCancel={onCancel}
      saveDescribedBy={saveError ? 'workflow-save-error' : undefined}
    >
      <TextField
        label={t('workflowEditor.id')}
        value={form.id}
        disabled={!isNew}
        onChange={(v) => setForm((f) => ({ ...f, id: v }))}
        placeholder={t('workflowEditor.idPlaceholder')}
        hint={isNew ? t('workflowEditor.idHint') : undefined}
      />
      <TextField
        label={t('workflowEditor.name')}
        value={form.name}
        onChange={(v) => setForm((f) => ({ ...f, name: v }))}
        placeholder={t('workflowEditor.namePlaceholder')}
      />
      <TextField
        label={t('workflowEditor.projectName')}
        value={form.projectName}
        onChange={(v) => setForm((f) => ({ ...f, projectName: v }))}
        hint={t('workflowEditor.projectHint')}
      />
      <SelectField
        label={t('workflowEditor.group')}
        value={form.groupId ?? ''}
        onChange={(v) => setForm((f) => ({ ...f, groupId: v }))}
        hint={t('workflowEditor.groupHint')}
        options={[
          { value: '', label: t('workflowEditor.noGroup') },
          ...groups.map((g) => ({ value: g.id, label: g.name })),
        ]}
      />
      <TextField
        label={t('workflowEditor.status')}
        value={form.status}
        onChange={(v) => setForm((f) => ({ ...f, status: v }))}
        placeholder="ACTIVE"
      />
      <TextAreaField
        label={t('workflowEditor.description')}
        wide
        rows={2}
        value={form.description}
        onChange={(v) => setForm((f) => ({ ...f, description: v }))}
      />
      <p className={fieldHintClass}>{t('workflowEditor.graphHint')}</p>
      <OrbEditor
        orbs={form.workflowOrbs ?? []}
        candidates={orbCandidates}
        stages={anchors}
        error={orbError}
        onChange={(workflowOrbs) => setForm((f) => ({ ...f, workflowOrbs }))}
      />
      <CheckboxField
        label={t('workflowEditor.promptRequired')}
        hint={t('workflowEditor.promptRequiredHint')}
        checked={form.promptRequired ?? false}
        onChange={(promptRequired) => setForm((f) => ({ ...f, promptRequired }))}
      />
      <TextAreaField
        label={t('workflowEditor.promptInstructions')}
        wide
        rows={3}
        value={form.promptInstructions ?? ''}
        onChange={(v) => setForm((f) => ({ ...f, promptInstructions: v }))}
        placeholder={t('workflowEditor.promptInstructionsPlaceholder')}
        hint={t('workflowEditor.promptInstructionsHint')}
      />
      <CheckboxField
        label={t('workflowEditor.dashboardTrigger')}
        checked={form.trigger?.dashboardButtonEnabled ?? false}
        onChange={(dashboardButtonEnabled) =>
          setForm((f) => ({
            ...f,
            trigger: {
              ...(f.trigger ?? {
                hermesSignalEnabled: false,
                fileDeliveryEnabled: false,
                dashboardButtonEnabled: false,
              }),
              dashboardButtonEnabled,
            },
          }))
        }
      />
      <TextField
        label={t('workflowEditor.customerId')}
        value={form.execution?.customerId ?? ''}
        onChange={(v) =>
          setForm((f) => ({
            ...f,
            execution: { ...(f.execution ?? {}), customerId: v },
          }))
        }
      />
    </EditorForm>
  );
}
