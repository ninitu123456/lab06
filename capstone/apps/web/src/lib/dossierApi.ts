import { z } from 'zod';
import { DossierSchema, type Dossier, type DossierInput } from '../types/contracts';
import { ApiError, fetchJson } from './apiClient';

export const DOSSIERS_URL = '/api/v2/dossiers';
export const dossierUrl = (id: string) => `${DOSSIERS_URL}/${encodeURIComponent(id)}`;

const DeleteResultSchema = z.object({ ok: z.literal(true), id: z.string() });

function authedInit(method: 'POST' | 'PATCH' | 'DELETE', token: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export function createDossier(input: DossierInput, token: string): Promise<Dossier> {
  return fetchJson(DOSSIERS_URL, DossierSchema, { init: authedInit('POST', token, input) });
}

export function updateDossier(id: string, patch: Partial<DossierInput>, token: string): Promise<Dossier> {
  return fetchJson(dossierUrl(id), DossierSchema, { init: authedInit('PATCH', token, patch) });
}

export function deleteDossier(id: string, token: string): Promise<{ ok: true; id: string }> {
  return fetchJson(dossierUrl(id), DeleteResultSchema, { init: authedInit('DELETE', token) });
}

/** Thông báo lỗi tiếng Việt theo mã HTTP. */
export function describeApiError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại';
    if (error.status === 403) return 'Chỉ tác giả mới được thay đổi hồ sơ này';
    if (error.status === 404) return 'Hồ sơ không tồn tại hoặc đã bị xoá';
    if (error.status === 0) return 'Không kết nối được máy chủ';
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}