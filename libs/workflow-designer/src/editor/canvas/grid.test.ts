import { GRID_SIZE, snapPosition } from './grid';

describe('snapPosition', () => {
  it('rounds to the nearest grid line', () => {
    expect(snapPosition({ x: 7, y: 9 }, true)).toEqual({ x: 0, y: GRID_SIZE });
    expect(snapPosition({ x: -25, y: 100 }, true)).toEqual({ x: -32, y: 96 });
  });

  it('leaves the position alone when off', () => {
    const p = { x: 7, y: 9 };
    expect(snapPosition(p, false)).toBe(p);
  });
});
