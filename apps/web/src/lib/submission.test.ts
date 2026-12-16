import { describe, expect, it } from 'vitest';
import { nextSubmission } from './submission';

const image = (name = 'a.png', lastModified = 1) => new File(['x'], name, { type: 'image/png', lastModified });

describe('nextSubmission', () => {
  it('keeps the id when the same content is retried', () => {
    const first = nextSubmission(null, 'caption', image());
    expect(nextSubmission(first, 'caption', image()).clientRequestId).toBe(first.clientRequestId);
  });

  it.each([
    ['caption', 'other caption', image()],
    ['file name', 'caption', image('b.png')],
    ['file version', 'caption', image('a.png', 2)],
  ])('creates a new id when the %s changes', (_what, caption, file) => {
    const first = nextSubmission(null, 'caption', image());
    expect(nextSubmission(first, caption, file).clientRequestId).not.toBe(first.clientRequestId);
  });

  it('creates a new id after a successful submission (previous is cleared)', () => {
    const first = nextSubmission(null, 'caption', image());
    expect(nextSubmission(null, 'caption', image()).clientRequestId).not.toBe(first.clientRequestId);
  });
});
