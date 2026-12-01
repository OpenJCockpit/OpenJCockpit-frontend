import { builtInNodeTypes } from '@openjcockpit/workflow-designer-core';
import { countLabel } from '../../labels';
import type { EditorNodeType } from '../types';

export type NodeMeta = Omit<EditorNodeType, 'component'>;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function plural(n: number, noun: string, one: string, many = one + 's'): string {
  return countLabel(noun, n, `${n} ${n === 1 ? one : many}`);
}

// Summaries read config defensively: it may be invalid mid-edit, so they never throw.

export const inputMeta: NodeMeta = {
  def: builtInNodeTypes.input!,
  icon: '→',
  category: 'io',
  summary(config) {
    if (!isRecord(config) || !Array.isArray(config.fields)) return '';
    return config.fields
      .map((f) => (isRecord(f) && typeof f.name === 'string' ? f.name : ''))
      .filter(Boolean)
      .join(', ');
  },
};

export const llmMeta: NodeMeta = {
  def: builtInNodeTypes.llm!,
  icon: '✦',
  category: 'llm',
  variants: [{ id: 'prompt', label: 'Prompt' }],
  summary(config) {
    if (
      !isRecord(config) ||
      typeof config.provider !== 'string' ||
      typeof config.model !== 'string'
    ) {
      return '';
    }
    return `${config.provider} · ${config.model}`;
  },
};

export const agentMeta: NodeMeta = {
  def: builtInNodeTypes.agent!,
  icon: '⚙',
  category: 'llm',
  variants: [{ id: 'agent', label: 'Agent' }],
  summary(config) {
    if (!isRecord(config) || typeof config.agentRef !== 'string' || config.agentRef === '') {
      return '';
    }
    const n = Array.isArray(config.tools) ? config.tools.length : 0;
    return `${config.agentRef} · ${plural(n, 'tool', 'tool')}`;
  },
};

export const jevMeta: NodeMeta = {
  def: builtInNodeTypes.jev!,
  icon: '⚖',
  category: 'jev',
  variants: [
    {
      id: 'choice',
      label: 'Choice',
      icon: '⑂',
      config: {
        questions: [
          {
            id: 'question',
            type: 'choice',
            instructions: '',
            criteria: {
              options: [
                { id: 'a', label: 'Option A' },
                { id: 'b', label: 'Option B' },
              ],
            },
          },
        ],
      },
    },
    {
      id: 'score',
      label: 'Score',
      icon: '▤',
      config: {
        questions: [
          {
            id: 'question',
            type: 'score',
            instructions: '',
            criteria: {
              scale: [
                { id: 'low', label: 'Low' },
                { id: 'medium', label: 'Medium' },
                { id: 'high', label: 'High' },
              ],
            },
          },
        ],
      },
    },
    {
      id: 'noul',
      label: 'Noul',
      icon: '◔',
      config: { questions: [{ id: 'question', type: 'noul', instructions: '' }] },
    },
  ],
  summary: (config) =>
    isRecord(config) && Array.isArray(config.questions)
      ? plural(config.questions.length, 'question', 'question')
      : '',
};

export const toolMeta: NodeMeta = {
  def: builtInNodeTypes.tool!,
  icon: '⚙',
  category: 'tools',
  summary: (config) => (isRecord(config) && typeof config.tool === 'string' ? config.tool : ''),
};

export const conditionMeta: NodeMeta = {
  def: builtInNodeTypes.condition!,
  icon: '⑂',
  category: 'logic',
  summary: (config) =>
    isRecord(config) && Array.isArray(config.branches)
      ? plural(config.branches.length, 'branch', 'branch', 'branches')
      : '',
};

export const httpMeta: NodeMeta = {
  def: builtInNodeTypes.http!,
  icon: '⇄',
  category: 'tools',
  summary: (config) =>
    isRecord(config) && typeof config.method === 'string' && typeof config.url === 'string'
      ? `${config.method} ${config.url}`
      : '',
};

export const retrievalMeta: NodeMeta = {
  def: builtInNodeTypes.retrieval!,
  icon: '⌕',
  category: 'tools',
  summary: (config) => (isRecord(config) && typeof config.source === 'string' ? config.source : ''),
};

export const transformMeta: NodeMeta = {
  def: builtInNodeTypes.transform!,
  icon: '⤨',
  category: 'data',
  summary(config) {
    if (!isRecord(config)) return '';
    if (config.mode === 'code') return 'code';
    return Array.isArray(config.fields) ? plural(config.fields.length, 'field', 'field') : '';
  },
};

export const approvalMeta: NodeMeta = {
  def: builtInNodeTypes.approval!,
  icon: '✓',
  category: 'logic',
  summary: (config) => (isRecord(config) && typeof config.prompt === 'string' ? config.prompt : ''),
};

export const mapMeta: NodeMeta = {
  def: builtInNodeTypes.map!,
  icon: '↻',
  category: 'logic',
  summary: (config) => (isRecord(config) && typeof config.items === 'string' ? config.items : ''),
};

export const outputMeta: NodeMeta = {
  def: builtInNodeTypes.output!,
  icon: '⏹',
  category: 'io',
  summary: () => '',
};
