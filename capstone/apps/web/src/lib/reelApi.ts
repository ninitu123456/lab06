import { ReelSchema, type Reel, type ReelInput } from '../types/contracts';
import { fetchJson } from './apiClient';

export const REELS_URL = '/api/v2/reels';
export const reelUrl = (id: string) => `${REELS_URL}/${encodeURIComponent(id)}`;

export function createReel(input: ReelInput, token: string): Promise<Reel> {
  return fetchJson(REELS_URL, ReelSchema, {
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(input),
    },
  });
}