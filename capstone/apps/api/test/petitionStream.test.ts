import { describe, expect, it } from 'vitest';
import { toSignatureEvent } from '../src/realtime/petitionStream.js';

const objectIdLike = { toString: () => 'aaaaaaaaaaaaaaaaaaaaaaa1' };

describe('toSignatureEvent', () => {
  it('maps a $inc update to a Pusher payload', () => {
    const change = {
      operationType: 'update',
      documentKey: { _id: objectIdLike },
      updateDescription: { updatedFields: { signatureCount: 42, updatedAt: new Date() }, removedFields: [] },
    };
    expect(toSignatureEvent(change)).toEqual({ id: 'aaaaaaaaaaaaaaaaaaaaaaa1', signatureCount: 42 });
  });

  it('ignores inserts, deletes and updates that do not touch the counter', () => {
    expect(toSignatureEvent({ operationType: 'insert', documentKey: { _id: objectIdLike } })).toBeNull();
    expect(toSignatureEvent({ operationType: 'delete', documentKey: { _id: objectIdLike } })).toBeNull();
    expect(
      toSignatureEvent({
        operationType: 'update',
        documentKey: { _id: objectIdLike },
        updateDescription: { updatedFields: { title: 'Đổi tên' } },
      }),
    ).toBeNull();
  });
});