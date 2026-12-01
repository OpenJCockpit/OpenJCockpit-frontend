import { annotationLabel, categoryLabel, nodeTypeLabel, variantLabel } from '../../labels';
import type { AnnotationType, EditorNodeType, NodeCategory } from '../../registry';

export interface PaletteEntry {
  key: string; // `${type}:${variantId}`
  type: string;
  variant?: string;
  label: string;
  icon: string;
  category: NodeCategory;
  config?: Record<string, unknown>;
}

export interface PaletteGroup {
  category: NodeCategory;
  label: string;
  items: PaletteEntry[];
}

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  io: 'Input / Output',
  llm: 'LLM',
  jev: 'JEV',
  logic: 'Logic',
  data: 'Data',
  tools: 'Tools',
  annotations: 'Annotations',
};

const CATEGORY_ORDER: NodeCategory[] = [
  'io',
  'llm',
  'jev',
  'logic',
  'data',
  'tools',
  'annotations',
];

/**
 * Node types offered for adding in v1. Hidden types stay in the schema and registry, so existing
 * nodes of those types still render and validate; they are only not offered in the palette.
 */
export const V1_PALETTE_TYPES: ReadonlySet<string> = new Set([
  'input',
  'agent',
  'tool',
  'approval',
  'condition',
  'output',
]);

/** One entry per variant, or a single default entry for a type without variants. */
export function toEntries(
  types: EditorNodeType[],
  annotations: AnnotationType[] = [],
  allowed?: ReadonlySet<string>,
): PaletteEntry[] {
  const notes: PaletteEntry[] = annotations
    .filter((a) => a.palette)
    .map((a) => ({
      key: `${a.kind}:default`,
      type: a.kind,
      label: annotationLabel(a.kind, a.label),
      icon: a.icon,
      category: 'annotations',
    }));
  const visible = allowed ? types.filter((t) => allowed.has(t.def.type)) : types;
  return [...toNodeEntries(visible), ...notes];
}

function toNodeEntries(types: EditorNodeType[]): PaletteEntry[] {
  return types.flatMap((t) => {
    if (!t.variants?.length) {
      return [
        {
          key: `${t.def.type}:default`,
          type: t.def.type,
          label: nodeTypeLabel(t.def.type, t.def.label),
          icon: t.icon,
          category: t.category,
        },
      ];
    }
    return t.variants.map((v) => ({
      key: `${t.def.type}:${v.id}`,
      type: t.def.type,
      variant: v.id,
      label: variantLabel(t.def.type, v.id, v.label),
      icon: v.icon ?? t.icon,
      category: t.category,
      config: v.config,
    }));
  });
}

export function groupByCategory(entries: PaletteEntry[]): PaletteGroup[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    label: categoryLabel(category, CATEGORY_LABELS[category]),
    items: entries.filter((e) => e.category === category),
  })).filter((g) => g.items.length > 0);
}
