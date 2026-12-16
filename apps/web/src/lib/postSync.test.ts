import { describe, expect, it } from 'vitest';
import { UploadError } from './mediaUpload';
import { backoffMs, MAX_AUTO_ATTEMPTS, toSyncFailure, transition } from './postSync';
import type { OutboxEntry } from '../types/outbox';

const entry = (over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  clientRequestId: '7d444840-9dc0-41d4-a716-446655440000',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài',
  status: 'pending',
  attempts: 0,
  createdAt: '2026-12-16T08:00:00.000Z',
  ...over,
});
const error = (kind: UploadError['kind']) =>
  ({ type: 'error', failure: { kind, message: `lỗi ${kind}` } }) as const;

describe('transition', () => {
  it('starts a pending post and counts the attempt', () => {
    expect(transition(entry({ lastError: 'cũ' }), { type: 'start' })).toMatchObject({
      status: 'syncing',
      attempts: 1,
      lastError: undefined,
    });
  });

  it.each(['syncing', 'failed'] as const)('ignores start while the post is %s', (status) => {
    const current = entry({ status });
    expect(transition(current, { type: 'start' })).toBe(current);
  });

  it('puts the post back in the queue after a network error', () => {
    expect(transition(entry({ status: 'syncing', attempts: 1 }), error('network'))).toMatchObject({
      status: 'pending',
      lastError: 'lỗi network',
    });
  });

  it('gives up on the network after the last automatic attempt', () => {
    const last = entry({ status: 'syncing', attempts: MAX_AUTO_ATTEMPTS });
    expect(transition(last, error('network')).status).toBe('failed');
  });

  it.each(['timeout', 'http', 'invalid'] as const)('asks the user after a %s error', (kind) => {
    expect(transition(entry({ status: 'syncing', attempts: 1 }), error(kind))).toMatchObject({
      status: 'failed',
      lastError: `lỗi ${kind}`,
    });
  });

  it('remembers the uploaded image so a retry skips the upload', () => {
    const mediaUrl = 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/a.jpg';
    const uploaded = transition(entry({ status: 'syncing' }), { type: 'uploaded', mediaUrl });
    expect(transition(uploaded, error('http')).mediaUrl).toBe(mediaUrl);
  });

  it('retry resets the attempts and keeps the same clientRequestId', () => {
    const failed = entry({ status: 'failed', attempts: 5, lastError: 'x' });
    expect(transition(failed, { type: 'retry' })).toEqual(entry({ lastError: undefined }));
  });
});

describe('backoffMs', () => {
  it('doubles from 2 seconds and never exceeds one minute', () => {
    expect([1, 2, 3, 4, 5, 6, 50].map(backoffMs)).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  });
});

describe('toSyncFailure', () => {
  it('treats a fetch TypeError as a network loss', () => {
    expect(toSyncFailure(new TypeError('Failed to fetch')).kind).toBe('network');
  });

  it('keeps the kind and message of UploadError', () => {
    expect(toSyncFailure(new UploadError('HTTP 500', 500))).toEqual({ kind: 'http', message: 'HTTP 500' });
  });
});
