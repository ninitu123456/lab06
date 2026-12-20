import { useReducer, type ReactNode } from 'react';
import { PulseDispatchContext, PulseStateContext } from './pulseContext';
import { initialPulseState, pulseReducer } from './pulseReducer';

/** dispatch của useReducer có identity ổn định -> giá trị PulseDispatchContext không bao giờ đổi. */
export function PulseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(pulseReducer, initialPulseState);

  return (
    <PulseDispatchContext.Provider value={dispatch}>
      <PulseStateContext.Provider value={state}>{children}</PulseStateContext.Provider>
    </PulseDispatchContext.Provider>
  );
}