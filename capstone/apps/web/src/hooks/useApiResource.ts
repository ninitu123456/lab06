import { useCallback, useEffect, useReducer, useState } from 'react';
import type { z } from 'zod';
import { ApiError, fetchJson, isAbortError } from '../lib/apiClient';

export type ResourceState<T> =
  | { status: 'loading'; data: T | null; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | null; error: ApiError };

type ResourceAction<T> =
  | { type: 'start' }
  | { type: 'success'; data: T }
  | { type: 'error'; error: ApiError };

function resourceReducer<T>(state: ResourceState<T>, action: ResourceAction<T>): ResourceState<T> {
  switch (action.type) {
    case 'start':
      return { status: 'loading', data: state.data, error: null };
    case 'success':
      return { status: 'success', data: action.data, error: null };
    case 'error':
      return { status: 'error', data: state.data, error: action.error };
  }
}

/**
 * Tải dữ liệu có huỷ (Lab 3): AbortController huỷ request cũ khi url đổi / unmount
 * -> không race (response cũ ghi đè response mới), không setState sau unmount.
 * `url = null` -> không tải (ví dụ chờ đăng nhập).
 */
export function useApiResource<T>(url: string | null, schema: z.ZodType<T>) {
  const [state, dispatch] = useReducer(resourceReducer<T>, { status: 'loading', data: null, error: null });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();

    const load = async () => {
      dispatch({ type: 'start' });
      try {
        const data = await fetchJson(url, schema, { signal: controller.signal });
        dispatch({ type: 'success', data });
      } catch (error) {
        if (isAbortError(error)) return;
        dispatch({
          type: 'error',
          error: error instanceof ApiError ? error : new ApiError('Không kết nối được máy chủ', 0),
        });
      }
    };

    void load();
    return () => controller.abort();
  }, [url, schema, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, reload };
}