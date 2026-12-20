import type { DossierFilter } from '../lib/filters';
import type { DossierStatus } from '../types/contracts';

export interface Announcement {
  /** Tăng dần để cùng một câu vẫn được đọc lại. */
  id: number;
  message: string;
}

export interface PulseState {
  dossierFilter: DossierFilter;
  /** Petition người dùng đã ký trong phiên này (để khoá nút, tránh ký lại). */
  signedPetitionIds: string[];
  announcement: Announcement | null;
}

export type PulseAction =
  | { type: 'dossierFilter/status'; status: DossierStatus | 'all' }
  | { type: 'dossierFilter/query'; query: string }
  | { type: 'dossierFilter/reset' }
  | { type: 'petition/signed'; petitionId: string }
  | { type: 'announce'; message: string };

export const initialPulseState: PulseState = {
  dossierFilter: { status: 'all', query: '' },
  signedPetitionIds: [],
  announcement: null,
};

/** Reducer THUẦN: không side effect, không mutate -> test bằng Vitest, an toàn với StrictMode. */
export function pulseReducer(state: PulseState, action: PulseAction): PulseState {
  switch (action.type) {
    case 'dossierFilter/status':
      if (state.dossierFilter.status === action.status) return state;
      return { ...state, dossierFilter: { ...state.dossierFilter, status: action.status } };

    case 'dossierFilter/query':
      if (state.dossierFilter.query === action.query) return state;
      return { ...state, dossierFilter: { ...state.dossierFilter, query: action.query } };

    case 'dossierFilter/reset':
      return { ...state, dossierFilter: initialPulseState.dossierFilter };

    case 'petition/signed':
      if (state.signedPetitionIds.includes(action.petitionId)) return state;
      return { ...state, signedPetitionIds: [...state.signedPetitionIds, action.petitionId] };

    case 'announce':
      return {
        ...state,
        announcement: { id: (state.announcement?.id ?? 0) + 1, message: action.message },
      };
  }
}