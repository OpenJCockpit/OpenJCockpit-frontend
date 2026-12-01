import { caretCoordinates } from './caretCoordinates';

/** jsdom reports a bogus line height; pin it to what a browser says for `line-height: normal`. */
function normalLineHeight() {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((target) => {
    const style = real(target);
    Object.defineProperty(style, 'lineHeight', { value: 'normal' });
    return style;
  });
}

function textarea(value: string) {
  const el = document.createElement('textarea');
  el.value = value;
  document.body.appendChild(el);
  return el;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('caretCoordinates', () => {
  it('uses the computed line height when it is a length', () => {
    const el = textarea('hello');
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((target) => {
      const style = real(target);
      Object.defineProperty(style, 'lineHeight', { value: '20px' });
      return style;
    });
    expect(caretCoordinates(el, 2).height).toBe(20);
  });

  it('falls back to the marker height when the line height is "normal"', () => {
    const el = textarea('hello');
    normalLineHeight();
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(18);
    expect(caretCoordinates(el, 2).height).toBe(18);
  });

  it('falls back to 16 when nothing can be measured, and removes its mirror', () => {
    const el = textarea('hello');
    normalLineHeight();
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(0);
    const before = document.body.children.length;
    expect(caretCoordinates(el, 5)).toEqual({ top: 0, left: 0, height: 16 });
    expect(document.body.children.length).toBe(before);
  });
});
