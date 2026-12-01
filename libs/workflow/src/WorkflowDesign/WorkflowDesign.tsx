import { useState, type ReactNode } from 'react';
import { useTranslation } from '@openjcockpit/i18n';
import { AgentsPanel } from './panels/agents/AgentsPanel';
import { GroupsPanel } from './panels/groups/GroupsPanel';
import { SkillsPanel } from './panels/skills/SkillsPanel';
import { SubagentsPanel } from './panels/subagents/SubagentsPanel';
import { WorkflowsPanel } from './panels/workflows/WorkflowsPanel';
import { Tab, TabNav } from '@openjcockpit/ui';
import { GraphDesignerLauncher } from './GraphDesignerLauncher';

type DesignTab = 'workflows' | 'graph' | 'groups' | 'agents' | 'subagents' | 'skills';

interface Props {
  /**
   * Renders the graph workflow designer. Supplied by the app, because feature libs cannot import
   * each other; without it there is no Graph tab.
   */
  renderGraphDesigner?: () => ReactNode;
}

export function WorkflowDesign({ renderGraphDesigner }: Props) {
  const { t } = useTranslation('workflow');
  const [tab, setTab] = useState<DesignTab>('workflows');

  return (
    <section className="workflow-design">
      <TabNav secondary aria-label={t('design.tabsLabel')}>
        <Tab active={tab === 'workflows'} onClick={() => setTab('workflows')}>
          {t('design.tabs.workflows')}
        </Tab>
        {renderGraphDesigner && (
          <Tab active={tab === 'graph'} onClick={() => setTab('graph')}>
            {t('design.tabs.graph')}
          </Tab>
        )}
        <Tab active={tab === 'groups'} onClick={() => setTab('groups')}>
          {t('design.tabs.groups')}
        </Tab>
        <Tab active={tab === 'agents'} onClick={() => setTab('agents')}>
          {t('design.tabs.agents')}
        </Tab>
        <Tab active={tab === 'subagents'} onClick={() => setTab('subagents')}>
          {t('design.tabs.subagents')}
        </Tab>
        <Tab active={tab === 'skills'} onClick={() => setTab('skills')}>
          {t('design.tabs.skills')}
        </Tab>
      </TabNav>

      {tab === 'workflows' && <WorkflowsPanel />}
      {tab === 'graph' && renderGraphDesigner && (
        <GraphDesignerLauncher renderGraphDesigner={renderGraphDesigner} />
      )}
      {tab === 'groups' && <GroupsPanel />}
      {tab === 'agents' && <AgentsPanel />}
      {tab === 'subagents' && <SubagentsPanel />}
      {tab === 'skills' && <SkillsPanel />}
    </section>
  );
}
