// @vitest-environment node
import { mapType } from './map';

const codes = (config: unknown) => mapType.validate?.(config).map((i) => i.code);
const base = { items: '{{input1.ticket_ids}}', concurrency: 'sequential' };

describe('map', () => {
  it('defaultConfig parses', () => {
    expect(mapType.configSchema.safeParse(mapType.defaultConfig).success).toBe(true);
  });

  it('never throws on malformed config', () => {
    expect(mapType.configSchema.safeParse({ concurrency: 'nope' }).success).toBe(false);
  });

  it('is the first type with two in ports', () => {
    const ports = mapType.ports(base);
    expect(ports.filter((p) => p.direction === 'in').map((p) => p.id)).toEqual(['in', 'next']);
    expect(ports.filter((p) => p.direction === 'out').map((p) => p.id)).toEqual(['item', 'done']);
  });

  it('outputPaths', () => {
    expect(mapType.outputPaths(base as never)).toEqual([
      { path: 'item' },
      { path: 'index', type: 'number' },
    ]);
  });

  it('templatedFields: items only', () => {
    expect(mapType.templatedFields(base as never)).toEqual([
      { path: 'items', value: '{{input1.ticket_ids}}' },
    ]);
  });

  it('map-items-empty', () => {
    expect(codes({ ...base, items: '' })).toEqual(['map-items-empty']);
    expect(codes({ ...base, items: '  ' })).toEqual(['map-items-empty']);
    expect(codes(base)).toEqual([]);
  });
});
