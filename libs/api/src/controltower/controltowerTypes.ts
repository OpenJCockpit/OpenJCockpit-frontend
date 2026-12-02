// ControlTower DTOs from the OpenJCockpit contract (shared/contracts, tag ControlTower), re-exported under
// ControlTower-prefixed names so the pages read naturally and nothing clashes with this library's own exports.
export type {
  InterviewQuestionDto as ControlTowerQuestion,
  InterviewTemplateDto as ControlTowerTemplate,
  InterviewKind as ControlTowerTemplateKind,
  InterviewTemplateRequest as ControlTowerCreateTemplate,
  DiscoverySpecTemplateDto as ControlTowerSpecTemplate,
  DiscoverySpecTemplateRequest as ControlTowerCreateSpecTemplate,
  InterviewAnswerDto as ControlTowerAnswer,
  InterviewDto as ControlTowerInterview,
  InterviewStatus as ControlTowerInterviewStatus,
  InterviewStartRequest as ControlTowerCreateInterview,
  DiscoverySpecDto as ControlTowerSpec,
  DiscoverySpecStatus as ControlTowerSpecStatus,
  DiscoverySpecGenerationRequest as ControlTowerSpecGenerationRequest,
  DiscoveryGraphDto as ControlTowerGraph,
  DiscoveryGraphNodeDto as ControlTowerGraphNode,
  DispatchProposalItemDto as ControlTowerQueueCandidate,
  DispatchOutcomeDto as ControlTowerDispatchOutcome,
  DispatchResult as ControlTowerDispatchResult,
} from '../generated/contract';
