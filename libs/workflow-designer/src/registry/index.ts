import { createRegistry } from './createRegistry';
import { AgentNode } from './components/AgentNode';
import { ApprovalNode } from './components/ApprovalNode';
import { ConditionNode } from './components/ConditionNode';
import { HttpNode } from './components/HttpNode';
import { InputNode } from './components/InputNode';
import { JevNode } from './components/JevNode';
import { LlmNode } from './components/LlmNode';
import { MapNode } from './components/MapNode';
import { OutputNode } from './components/OutputNode';
import { RetrievalNode } from './components/RetrievalNode';
import { ToolNode } from './components/ToolNode';
import { TransformNode } from './components/TransformNode';
import { GroupNode } from './components/GroupNode';
import { NoteNode } from './components/NoteNode';
import { UnknownNode } from './components/UnknownNode';
import {
  AgentForm,
  ApprovalForm,
  ConditionForm,
  HttpForm,
  InputForm,
  JevForm,
  LlmForm,
  MapForm,
  OutputForm,
  RetrievalForm,
  ToolForm,
  TransformForm,
} from './forms';
import { GroupForm, NoteForm } from './forms/AnnotationForms';
import {
  agentMeta,
  approvalMeta,
  conditionMeta,
  httpMeta,
  inputMeta,
  jevMeta,
  llmMeta,
  mapMeta,
  outputMeta,
  retrievalMeta,
  toolMeta,
  transformMeta,
} from './components/meta';

export const registry = createRegistry(
  [
    { ...inputMeta, component: InputNode, form: InputForm },
    { ...agentMeta, component: AgentNode, form: AgentForm },
    { ...llmMeta, component: LlmNode, form: LlmForm },
    { ...jevMeta, component: JevNode, form: JevForm },
    { ...toolMeta, component: ToolNode, form: ToolForm },
    { ...httpMeta, component: HttpNode, form: HttpForm },
    { ...retrievalMeta, component: RetrievalNode, form: RetrievalForm },
    { ...transformMeta, component: TransformNode, form: TransformForm },
    { ...conditionMeta, component: ConditionNode, form: ConditionForm },
    { ...approvalMeta, component: ApprovalNode, form: ApprovalForm },
    { ...mapMeta, component: MapNode, form: MapForm },
    { ...outputMeta, component: OutputNode, form: OutputForm },
  ],
  UnknownNode,
  [
    { kind: 'note', label: 'Note', icon: '✎', component: NoteNode, form: NoteForm, palette: true },
    {
      kind: 'group',
      label: 'Group',
      icon: '▭',
      component: GroupNode,
      form: GroupForm,
      palette: false,
    },
  ],
);

export { createRegistry } from './createRegistry';
export const nodeTypes = registry.nodeTypes;
export {
  connectionCandidates,
  explainConnection,
  findDanglingEdges,
  isValidConnection,
  portsOf,
  type ConnectCandidateNode,
  type ConnectCandidatePort,
  type ConnectionRefusal,
  type ConnectionVerdict,
  type DanglingEdge,
} from './connections';
export { IssuesContext, NodeActionsContext, useNodeIssues, type NodeActions } from './issues';
export { builtInProviders, getProvider, type ProviderDef } from './providers';
export {
  builtInRetrievalSources,
  getRetrievalSource,
  type RetrievalSourceDef,
} from '@openjcockpit/workflow-designer-core';
export { builtInTools, getTool, type ToolDef } from '@openjcockpit/workflow-designer-core';
export type {
  AnnotationFormProps,
  AnnotationType,
  ConfigFormProps,
  EditorNodeType,
  NodeCategory,
  PaletteVariant,
  Registry,
} from './types';
