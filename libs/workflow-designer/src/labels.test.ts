import * as reactI18next from 'react-i18next';

import {
  annotationLabel,
  categoryLabel,
  countLabel,
  nodeTypeLabel,
  portLabel,
  tr,
  variantLabel,
} from './labels';

vi.mock('react-i18next', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-i18next')>();
  return { ...actual, getI18n: vi.fn(actual.getI18n) };
});

describe('labels', () => {
  it('resolves translated labels through the global instance', () => {
    expect(nodeTypeLabel('llm', 'x')).toBe('LLM');
    expect(nodeTypeLabel('not-a-type')).toBe('not-a-type');
    expect(categoryLabel('nope', 'Fallback')).toBe('Fallback');
    expect(annotationLabel('note', 'Fallback')).not.toBe('');
    expect(variantLabel('nope', 'v', 'Fallback')).toBe('Fallback');
    expect(portLabel('nope', 'p', 'Fallback')).toBe('Fallback');
    expect(countLabel('tool', 2, '2 tools')).toBe('2 tools');
    expect(tr('missing.key', 'Default')).toBe('Default');
  });

  it('falls back to the default text when no i18n instance is registered', () => {
    vi.mocked(reactI18next.getI18n).mockReturnValueOnce(
      undefined as unknown as ReturnType<typeof reactI18next.getI18n>,
    );
    expect(tr('any.key', 'Default')).toBe('Default');
  });
});
