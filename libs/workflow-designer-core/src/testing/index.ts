import triageFixture from '../schema/fixtures/triage.workflow.json';
import { WorkflowSchema, type Workflow } from '../schema';

/** A parsed, valid sample definition for tests. */
export const fixtureDefinition = (): Workflow =>
  WorkflowSchema.parse(structuredClone(triageFixture));
