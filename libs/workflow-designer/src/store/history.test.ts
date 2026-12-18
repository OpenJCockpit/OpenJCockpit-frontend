import { createHistory } from './history';

describe('createHistory', () => {
  it('undoes and redoes in order', () => {
    const h = createHistory<number>({ limit: 10 });
    h.push(1);
    h.push(2);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(1);
    expect(h.undo(1)).toBeUndefined();
    expect(h.redo(1)).toBe(2);
    expect(h.redo(2)).toBe(3);
    expect(h.redo(3)).toBeUndefined();
  });

  it('clears redo on push', () => {
    const h = createHistory<number>({ limit: 10 });
    h.push(1);
    h.undo(2);
    expect(h.canRedo()).toBe(true);
    h.push(5);
    expect(h.canRedo()).toBe(false);
  });

  it('drops the oldest entries past the limit', () => {
    const h = createHistory<number>({ limit: 3 });
    for (let i = 1; i <= 5; i++) h.push(i);
    expect([h.undo(6), h.undo(5), h.undo(4)]).toEqual([5, 4, 3]);
    expect(h.canUndo()).toBe(false);
  });

  it('reports availability and clears', () => {
    const h = createHistory<number>({ limit: 3 });
    expect(h.canUndo()).toBe(false);
    h.push(1);
    expect(h.canUndo()).toBe(true);
    h.undo(2);
    expect(h.canRedo()).toBe(true);
    h.clear();
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
  });
});
