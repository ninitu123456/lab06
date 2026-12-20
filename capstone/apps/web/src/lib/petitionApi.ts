import { MySignatureSchema, PetitionSchema, type Petition } from '../types/contracts';
import { ApiError, fetchJson } from './apiClient';

export const PETITIONS_URL = '/api/v2/petitions';
export const PETITION_CHANNEL = 'pulse-petitions';
export const SIGNATURE_EVENT = 'signature.count';

const petitionUrl = (id: string) => `${PETITIONS_URL}/${encodeURIComponent(id)}`;

export function signPetition(id: string, token: string): Promise<Petition> {
  return fetchJson(`${petitionUrl(id)}/signatures`, PetitionSchema, {
    init: { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
  });
}

export function fetchMySignature(id: string, token: string, signal?: AbortSignal): Promise<{ signed: boolean }> {
  return fetchJson(`${petitionUrl(id)}/signatures/me`, MySignatureSchema, {
    signal,
    init: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export function describePetitionError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại';
    if (error.status === 404) return 'Petition không tồn tại';
    return error.message;
  }
  return 'Không kết nối được máy chủ';
}