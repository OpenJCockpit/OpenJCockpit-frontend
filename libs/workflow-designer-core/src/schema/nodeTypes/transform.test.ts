// @vitest-environment node
import { transformType } from './transform';

const codes = (config: unknown) => transformType.validate?.(config).map((i) => i.code);

describe('transform', () => {
  it('defaultConfig parses', () => {
    expect(transformType.configSchema.safeParse(transformType.defaultConfig).success).toBe(true);
  });

  it('never throws on malformed config', () => {
    expect(transformType.configSchema.safeParse({ mode: 'nope' }).success).toBe(false);
  });

  it('ports are fixed regardless of mode', () => {
    expect(transformType.ports({ mode: 'fields', fields: [] }).map((p) => p.id)).toEqual([
      'in',
      'out',
    ]);
    expect(transformType.ports({ mode: 'code', code: '' }).map((p) => p.id)).toEqual(['in', 'out']);
  });

  describe('fields mode', () => {
    const config = {
      mode: 'fields',
      fields: [
        { name: 'a', value: '{{x.y}}' },
        { name: 'b', value: 'z', parseJson: true },
      ],
    };

    it('templatedFields', () => {
      expect(transformType.templatedFields(config as never)).toEqual([
        { path: 'fields[0].value', value: '{{x.y}}' },
        { path: 'fields[1].value', value: 'z' },
      ]);
    });

    it('outputPaths: typed string unless parseJson', () => {
      expect(transformType.outputPaths(config as never)).toEqual([
        { path: 'a', type: 'string' },
        { path: 'b' },
      ]);
    });

    it('transform-field-id', () => {
      expect(codes({ mode: 'fields', fields: [{ name: 'Bad Name', value: '' }] })).toEqual([
        'transform-field-id',
      ]);
      expect(codes({ mode: 'fields', fields: [{ name: 'ok', value: '' }] })).toEqual([]);
    });

    it('transform-field-duplicate', () => {
      expect(
        codes({
          mode: 'fields',
          fields: [
            { name: 'a', value: '' },
            { name: 'a', value: '' },
          ],
        }),
      ).toEqual(['transform-field-duplicate']);
    });
  });

  describe('code mode', () => {
    const config = { mode: 'code', code: 'return { x: 1 };' };

    it('templatedFields is always empty', () => {
      expect(transformType.templatedFields(config as never)).toEqual([]);
    });

    it('outputPaths is always any, regardless of outputSchema', () => {
      expect(transformType.outputPaths(config as never)).toBe('any');
      expect(transformType.outputPaths({ ...config, outputSchema: { type: 'object' } })).toBe(
        'any',
      );
    });

    it('transform-code-empty', () => {
      expect(codes({ mode: 'code', code: '' })).toEqual(['transform-code-empty']);
      expect(codes({ mode: 'code', code: '  ' })).toEqual(['transform-code-empty']);
      expect(codes(config)).toEqual([]);
    });

    it('transform-code-template-literal', () => {
      expect(codes({ mode: 'code', code: 'return {{ x }};' })).toEqual([
        'transform-code-template-literal',
      ]);
      expect(codes(config)).toEqual([]);
    });
  });
});
