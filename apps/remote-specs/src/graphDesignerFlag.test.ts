import { afterEach, describe, expect, it, vi } from 'vitest';
import { GRAPH_DESIGNER_FLAG, isGraphDesignerEnabled } from './graphDesignerFlag';

describe('isGraphDesignerEnabled', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.removeItem(GRAPH_DESIGNER_FLAG);
  });

  it('is off by default and on when the key is 1', () => {
    expect(isGraphDesignerEnabled()).toBe(false);
    window.localStorage.setItem(GRAPH_DESIGNER_FLAG, '1');
    expect(isGraphDesignerEnabled()).toBe(true);
  });

  it('is off when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isGraphDesignerEnabled()).toBe(false);
  });
});
