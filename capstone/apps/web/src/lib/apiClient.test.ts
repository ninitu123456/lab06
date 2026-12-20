import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, fetchJson, isAbortError } from './apiClient';

const ItemSchema = z.object({ id: z.string() });

// Mock ĐẦY ĐỦ Response (ok + status), không chỉ { json } (Slide 29 #5).
const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchJson', () => {
  it('returns schema-validated data on 200', async () => {
    vi.stubGlobal('fetch', respond(200, { id: 'a1' }));
    await expect(fetchJson('/api/x', ItemSchema)).resolves.toEqual({ id: 'a1' });
  });

  it('throws ApiError with the server message on 401 / 500', async () => {
    vi.stubGlobal('fetch', respond(401, { error: 'Unauthorized' }));
    await expect(fetchJson('/api/x', ItemSchema)).rejects.toMatchObject({ name: 'ApiError', status: 401, message: 'Unauthorized' });

    vi.stubGlobal('fetch', respond(500, 'boom'));
    await expect(fetchJson('/api/x', ItemSchema)).rejects.toMatchObject({ status: 500, message: 'HTTP 500' });
  });

  it('throws 502 when a 200 response breaks the contract', async () => {
    vi.stubGlobal('fetch', respond(200, { id: 42 }));
    await expect(fetchJson('/api/x', ItemSchema)).rejects.toMatchObject({ status: 502 });
  });

  it('passes the AbortSignal through and surfaces AbortError untouched', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        Promise.reject(init?.signal?.aborted ? new DOMException('Aborted', 'AbortError') : new Error('no signal')),
      ),
    );
    controller.abort();
    const error = await fetchJson('/api/x', ItemSchema, { signal: controller.signal }).catch((e: unknown) => e);
    expect(isAbortError(error)).toBe(true);
    expect(error).not.toBeInstanceOf(ApiError);
  });
});