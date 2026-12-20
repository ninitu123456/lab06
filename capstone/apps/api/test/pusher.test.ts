import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSafePublisher } from '../src/lib/pusher.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createSafePublisher', () => {
  it('forwards channel, event and data to Pusher', async () => {
    const trigger = vi.fn(async () => ({}));
    await createSafePublisher(trigger).publish('petitions', 'signed', { id: 'p1' });
    expect(trigger).toHaveBeenCalledWith('petitions', 'signed', { id: 'p1' });
  });

  it('never throws when Pusher fails — it only logs', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const publisher = createSafePublisher(async () => {
      throw new Error('Pusher timeout');
    });
    await expect(publisher.publish('petitions', 'signed', {})).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith('[pulse-api] pusher publish petitions/signed failed:', 'Pusher timeout');
  });
});