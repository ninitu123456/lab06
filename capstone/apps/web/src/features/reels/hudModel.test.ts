import { describe, expect, it } from 'vitest';
import { computeHudModel, fpsLevel, TRAIL_FRAMES } from './hudModel';

const size = { width: 400, height: 400 }; // scale = 10px / đơn vị giật
const frames = Array.from({ length: 60 }, (_, i) => ({ t: i / 60, fps: 60, recoilX: 1, recoilY: 2 }));

describe('fpsLevel', () => {
  it('classifies frame rates', () => {
    expect(fpsLevel(60)).toBe('good');
    expect(fpsLevel(47)).toBe('warn');
    expect(fpsLevel(20)).toBe('bad');
  });
});

describe('computeHudModel', () => {
  it('moves the crosshair right/up with recoil and keeps a bounded trail', () => {
    const model = computeHudModel(frames, 59, size, false);
    expect(model?.crosshair).toEqual({ x: 210, y: 180 });
    expect(model?.trail).toHaveLength(TRAIL_FRAMES);
    expect(model?.fpsText).toBe('60 FPS');
    expect(model?.recoilText).toBe('Giật X 1.00 · Y 2.00');
  });

  it('keeps the crosshair still and drops the trail when reduced motion is on', () => {
    const model = computeHudModel(frames, 59, size, true);
    expect(model?.crosshair).toEqual({ x: 200, y: 200 });
    expect(model?.trail).toEqual([]);
  });

  it('returns null before the first frame or with a zero-size canvas', () => {
    expect(computeHudModel(frames, -1, size, false)).toBeNull();
    expect(computeHudModel(frames, 0, { width: 0, height: 0 }, false)).toBeNull();
  });
});