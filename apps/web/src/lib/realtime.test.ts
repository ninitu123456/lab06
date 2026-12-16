import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.hoisted: spy phải tồn tại trước khi vi.mock (được hoist lên đầu file) chạy.
const { constructorSpy, disconnectSpy } = vi.hoisted(() => ({
  constructorSpy: vi.fn(),
  disconnectSpy: vi.fn(),
}));

vi.mock('pusher-js', () => ({
  default: class FakePusher {
    constructor(...args: unknown[]) {
      constructorSpy(...args);
    }
    disconnect() {
      disconnectSpy();
    }
  },
}));

// Không đọc import.meta.env thật trong unit test.
vi.mock('./env', () => ({
  env: { VITE_PUSHER_KEY: 'test-key', VITE_PUSHER_CLUSTER: 'ap1' },
}));

// Module realtime giữ bộ đếm ở cấp module -> nạp lại module mới cho từng test.
async function loadRealtime() {
  return import('./realtime');
}

beforeEach(() => {
  vi.resetModules();
  constructorSpy.mockClear();
  disconnectSpy.mockClear();
});

describe('acquirePusher (shared connection with ref counting)', () => {
  it('feed and stories share ONE Pusher connection', async () => {
    const { acquirePusher } = await loadRealtime();
    const feed = acquirePusher();
    const stories = acquirePusher();

    expect(constructorSpy).toHaveBeenCalledTimes(1);
    expect(constructorSpy).toHaveBeenCalledWith('test-key', { cluster: 'ap1' });
    expect(stories.pusher).toBe(feed.pusher);

    feed.release();
    stories.release();
  });

  it('disconnects only after the LAST lease is released', async () => {
    const { acquirePusher } = await loadRealtime();
    const feed = acquirePusher();
    const stories = acquirePusher();

    feed.release();
    expect(disconnectSpy).not.toHaveBeenCalled();

    stories.release();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('releasing the same lease twice does not break the counter', async () => {
    const { acquirePusher } = await loadRealtime();
    const feed = acquirePusher();
    const stories = acquirePusher();

    feed.release();
    feed.release(); // StrictMode / cleanup lặp
    expect(disconnectSpy).not.toHaveBeenCalled();

    stories.release();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('creates a fresh connection after everything was released (StrictMode remount)', async () => {
    const { acquirePusher } = await loadRealtime();
    const first = acquirePusher();
    first.release();

    const second = acquirePusher();
    expect(constructorSpy).toHaveBeenCalledTimes(2);
    expect(second.pusher).not.toBe(first.pusher);
    second.release();
  });
});