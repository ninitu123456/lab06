import { createContext, useContext, type Dispatch } from 'react';
import type { PulseAction, PulseState } from './pulseReducer';

/**
 * Split Context (Lab 5): state và dispatch ở 2 context riêng.
 * Component chỉ cần dispatch (nút, form) KHÔNG render lại khi state đổi.
 */
export const PulseStateContext = createContext<PulseState | null>(null);
export const PulseDispatchContext = createContext<Dispatch<PulseAction> | null>(null);

export function usePulseState(): PulseState {
  const state = useContext(PulseStateContext);
  if (!state) throw new Error('usePulseState must be used inside <PulseProvider>');
  return state;
}

export function usePulseDispatch(): Dispatch<PulseAction> {
  const dispatch = useContext(PulseDispatchContext);
  if (!dispatch) throw new Error('usePulseDispatch must be used inside <PulseProvider>');
  return dispatch;
}