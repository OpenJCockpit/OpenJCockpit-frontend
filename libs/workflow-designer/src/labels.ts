import { getI18n } from 'react-i18next';

/**
 * Labels that live in data (node types, categories, ports, summaries) are resolved through the
 * global i18next instance, because the code that builds them is not React. Components that show
 * them call `useTranslation` so they re-render when the language changes.
 */
export function tr(
  key: string,
  defaultValue: string,
  options: Record<string, unknown> = {},
): string {
  const i18n = getI18n();
  if (!i18n) return defaultValue;
  return i18n.t(key, { ns: 'workflowDesigner', defaultValue, ...options });
}

export const nodeTypeLabel = (type: string, fallback: string = type): string =>
  tr(`nodeTypes.${type}`, fallback);

export const categoryLabel = (category: string, fallback: string): string =>
  tr(`categories.${category}`, fallback);

export const annotationLabel = (kind: string, fallback: string): string =>
  tr(`annotations.${kind}`, fallback);

export const variantLabel = (type: string, variant: string, fallback: string): string =>
  tr(`variants.${type}.${variant}`, fallback);

/** A port of a fixed-port node type. Ports named by the user (condition branches) keep their own text. */
export const portLabel = (type: string, portId: string, fallback: string): string =>
  tr(`ports.${type}.${portId}`, fallback);

/** "2 tools", "1 branch": `noun` is one of the `counts` keys. */
export const countLabel = (noun: string, count: number, fallback: string): string =>
  tr(`counts.${noun}`, fallback, { count });
