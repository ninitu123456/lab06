import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameBatcher } from './frameBatcher';

let frames: Map<number, () => void>;

beforeEach(() => {
  frames = new Map();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set((id += 1), callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const nextFrame = () => {
  const due = [...frames.values()];
  frames.clear();
  due.forEach((callback) => callback());
};

describe('createFrameBatcher', () => {
  it('renders once per frame however many tokens arrive, and loses none', () => {
    const render = vi.fn();
    const batcher = createFrameBatcher(render);
    for (let token = 0; token < 500; token += 1) batcher.push('a');
    expect(render).not.toHaveBeenCalled();
    nextFrame();
    expect(render).toHaveBeenCalledExactlyOnceWith('a'.repeat(500));

    batcher.push('b');
    batcher.push('c');
    nextFrame();
    expect(render).toHaveBeenCalledTimes(2);
    expect(render).toHaveBeenLastCalledWith(`${'a'.repeat(500)}bc`);
  });

  it('does nothing in a frame without new text', () => {
    const render = vi.fn();
    createFrameBatcher(render).push('a');
    nextFrame();
    nextFrame();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('finish() renders the rest without waiting for a frame, so a hidden tab still gets the whole text', () => {
    const render = vi.fn();
    const batcher = createFrameBatcher(render);
    batcher.push('Khán đài ');
    batcher.push('B');
    batcher.finish();
    expect(render).toHaveBeenCalledExactlyOnceWith('Khán đài B');
    nextFrame();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('cancel() drops what was waiting', () => {
    const render = vi.fn();
    const batcher = createFrameBatcher(render);
    batcher.push('a');
    batcher.cancel();
    nextFrame();
    expect(render).not.toHaveBeenCalled();
  });
});
