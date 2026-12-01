import { agentType } from './agent';
import { approvalType } from './approval';
import { conditionType } from './condition';
import { httpType } from './http';
import { inputType } from './input';
import { jevType } from './jev';
import { llmType } from './llm';
import { mapType } from './map';
import { outputType } from './output';
import { retrievalType } from './retrieval';
import { toolType } from './tool';
import { transformType } from './transform';
import type { NodeTypeDef } from './types';

export type { DataType, NodeIssue, NodeTypeDef, OutputField, Port, TemplatedField } from './types';

export const builtInNodeTypes: Record<string, NodeTypeDef> = {
  input: inputType,
  llm: llmType,
  agent: agentType,
  jev: jevType,
  tool: toolType,
  http: httpType,
  retrieval: retrievalType,
  transform: transformType,
  condition: conditionType,
  approval: approvalType,
  map: mapType,
  output: outputType,
};

/** Unknown types return `undefined`, never throw. */
export function getNodeType(type: string): NodeTypeDef | undefined {
  return Object.prototype.hasOwnProperty.call(builtInNodeTypes, type)
    ? builtInNodeTypes[type]
    : undefined;
}
