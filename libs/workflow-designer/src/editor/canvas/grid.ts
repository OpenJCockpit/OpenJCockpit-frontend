export const GRID_SIZE = 16;

/** Rounds a position to the grid. Returns it unchanged when snapping is off. */
export function snapPosition(p: { x: number; y: number }, on: boolean): { x: number; y: number } {
  if (!on) return p;
  return { x: Math.round(p.x / GRID_SIZE) * GRID_SIZE, y: Math.round(p.y / GRID_SIZE) * GRID_SIZE };
}
