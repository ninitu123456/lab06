import { describe, expect, it } from 'vitest';
import {
  findFrameIndex,
  generateSampleTelemetry,
  MAX_TELEMETRY_FRAMES,
  parseTelemetryFile,
  summarizeTelemetry,
} from './telemetry';

const frames = [0, 0.5, 1, 1.5].map((t) => ({ t, fps: 60, recoilX: 0, recoilY: t }));

describe('findFrameIndex', () => {
  it('returns the last frame at or before the given time', () => {
    expect(findFrameIndex(frames, -1)).toBe(-1);
    expect(findFrameIndex(frames, 0)).toBe(0);
    expect(findFrameIndex(frames, 0.74)).toBe(1);
    expect(findFrameIndex(frames, 99)).toBe(3);
    expect(findFrameIndex([], 1)).toBe(-1);
  });
});

describe('summarizeTelemetry', () => {
  it('computes average/min fps and peak recoil magnitude', () => {
    const summary = summarizeTelemetry([
      { t: 0, fps: 60, recoilX: 3, recoilY: 4 },
      { t: 1, fps: 50, recoilX: 0, recoilY: 1 },
    ]);
    expect(summary).toEqual({ frames: 2, avgFps: 55, minFps: 50, peakRecoil: 5 });
    expect(summarizeTelemetry([])).toBeNull();
  });
});

describe('generateSampleTelemetry', () => {
  it('is deterministic, 60 frames per second and capped at 3600 frames', () => {
    const first = generateSampleTelemetry(10);
    expect(first).toHaveLength(600);
    expect(generateSampleTelemetry(10)).toEqual(first);
    expect(generateSampleTelemetry(120)).toHaveLength(MAX_TELEMETRY_FRAMES);
  });

  it('produces recoil only while firing', () => {
    const sample = generateSampleTelemetry(2);
    expect(sample.find((frame) => frame.t === 0.3)?.recoilY).toBeGreaterThan(0);
    expect(sample.find((frame) => frame.t === 1.5)?.recoilY).toBe(0);
  });
});

describe('parseTelemetryFile', () => {
  it('sorts frames and drops frames beyond the video', () => {
    const text = JSON.stringify([
      { t: 2, fps: 60, recoilX: 0, recoilY: 1 },
      { t: 1, fps: 60, recoilX: 0, recoilY: 1 },
      { t: 30, fps: 60, recoilX: 0, recoilY: 1 },
    ]);
    expect(parseTelemetryFile(text, 5).map((frame) => frame.t)).toEqual([1, 2]);
  });

  it('rejects invalid JSON and wrong shapes', () => {
    expect(() => parseTelemetryFile('{oops', 5)).toThrow('JSON');
    expect(() => parseTelemetryFile('[{"t":"x"}]', 5)).toThrow('mảng');
  });
});