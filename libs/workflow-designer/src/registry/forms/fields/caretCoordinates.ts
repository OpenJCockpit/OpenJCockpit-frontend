const MIRRORED = [
  'boxSizing',
  'width',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'wordSpacing',
  'tabSize',
] as const;

/**
 * Where the caret sits in a textarea, relative to the textarea's own top-left corner. Renders the
 * text before the caret in an invisible copy of the element and measures a marker after it.
 */
export function caretCoordinates(
  el: HTMLTextAreaElement,
  caret: number,
): { top: number; left: number; height: number } {
  const style = window.getComputedStyle(el);
  const mirror = document.createElement('div');
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.overflowWrap = 'break-word';
  for (const prop of MIRRORED) mirror.style[prop] = style[prop];
  mirror.textContent = el.value.slice(0, caret);
  const marker = document.createElement('span');
  marker.textContent = el.value.slice(caret) || '.';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const result = {
    top: marker.offsetTop - el.scrollTop,
    left: marker.offsetLeft - el.scrollLeft,
    height: parseFloat(style.lineHeight) || marker.offsetHeight || 16,
  };
  document.body.removeChild(mirror);
  return result;
}
