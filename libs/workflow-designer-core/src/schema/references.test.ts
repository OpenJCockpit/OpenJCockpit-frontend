// @vitest-environment node
import {
  parseReferences,
  rewriteReferences,
  rewriteReferencesMap,
  rewriteVariableReferences,
} from './references';

describe('parseReferences', () => {
  it.each([
    ['{{a.b}}', 'a', ['b']],
    ['{{ a.b.0.c }}', 'a', ['b', '0', 'c']],
    ['{{$vars.x}}', '$vars', ['x']],
    ['{{input.x}}', 'input', ['x']],
    ['{{vars.x}}', 'vars', ['x']],
    ['{{a}}', 'a', []],
  ])('parses %s', (text, root, segments) => {
    const { refs, errors } = parseReferences(text);
    expect(errors).toEqual([]);
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ root, segments });
  });

  it('finds several references in one string', () => {
    const { refs } = parseReferences('x {{a.b}} y {{c.d}} z');
    expect(refs.map((r) => r.raw)).toEqual(['{{a.b}}', '{{c.d}}']);
  });

  it('treats an escaped opener as text', () => {
    expect(parseReferences('\\{{a.b}}')).toEqual({ refs: [], errors: [] });
    expect(parseReferences('\\{{a.b}} {{c.d}}').refs).toHaveLength(1);
  });

  it.each([['{{}}'], ['{{a b}}'], ['{{a + 1}}'], ['{{a.}}'], ['{{a.b'], ['{{A.b}}'], ['{{f(x)}}']])(
    'reports a syntax error for %s',
    (text) => {
      const { refs, errors } = parseReferences(text);
      expect(refs).toEqual([]);
      expect(errors).toHaveLength(1);
    },
  );

  it('returns nothing for plain text', () => {
    expect(parseReferences('no refs here')).toEqual({ refs: [], errors: [] });
  });
});

describe('rewriteReferences', () => {
  it.each([
    ['{{a.b}}', '{{c.b}}'],
    ['{{ a.b.0 }}', '{{ c.b.0 }}'],
    ['x {{a.b}} y {{a}} z {{d.a}}', 'x {{c.b}} y {{c}} z {{d.a}}'],
    ['\\{{a.b}} {{a.b}}', '\\{{a.b}} {{c.b}}'],
    ['{{a b}} {{a.b', '{{a b}} {{a.b'],
    ['{{a1.b}} {{$vars.a}}', '{{a1.b}} {{$vars.a}}'],
    ['no refs', 'no refs'],
  ])('rewrites %s', (text, expected) => {
    expect(rewriteReferences(text, 'a', 'c')).toBe(expected);
  });

  it('returns the input for from === to', () => {
    expect(rewriteReferences('{{a.b}}', 'a', 'a')).toBe('{{a.b}}');
  });
});

describe('rewriteReferencesMap', () => {
  it('renames all roots simultaneously, so chains do not compound', () => {
    const map = new Map([
      ['a', 'b'],
      ['b', 'c'],
    ]);
    expect(rewriteReferencesMap('{{a.x}} and {{ b.y }}', map)).toBe('{{b.x}} and {{ c.y }}');
  });

  it('leaves other roots, escapes and malformed references alone', () => {
    const map = new Map([['a', 'b']]);
    const text = '{{other.x}} \\{{a.x}} {{a..x}}';
    expect(rewriteReferencesMap(text, map)).toBe(text);
  });
});

describe('rewriteVariableReferences', () => {
  it.each([
    ['{{$vars.tone}}', '{{$vars.mood}}'],
    ['{{ $vars.tone }} and {{$vars.tone}}', '{{ $vars.mood }} and {{$vars.mood}}'],
    ['{{$vars.tone.deep.path}}', '{{$vars.mood.deep.path}}'],
    ['{{$vars.tone_2}} {{$vars.tones}}', '{{$vars.tone_2}} {{$vars.tones}}'],
    ['{{tone.x}} {{$vars.other}}', '{{tone.x}} {{$vars.other}}'],
    ['{{x.tone}}', '{{x.tone}}'],
    ['\\{{$vars.tone}}', '\\{{$vars.tone}}'],
    ['{{$vars..tone}} {{$vars.tone', '{{$vars..tone}} {{$vars.tone'],
    ['plain text', 'plain text'],
  ])('%s', (text, expected) => {
    expect(rewriteVariableReferences(text, 'tone', 'mood')).toBe(expected);
  });

  it('returns the same string when nothing changed or from === to', () => {
    const text = '{{$vars.other}}';
    expect(rewriteVariableReferences(text, 'tone', 'mood')).toBe(text);
    expect(rewriteVariableReferences('{{$vars.tone}}', 'tone', 'tone')).toBe('{{$vars.tone}}');
  });
});
