import { createContext, useContext } from 'react';
import type { PulseTool } from './tools';

export interface WebMcpValue {
  tools: readonly PulseTool[];
  /** Trình duyệt có document/navigator.modelContext không. */
  supported: boolean;
}

export const WebMcpContext = createContext<WebMcpValue | null>(null);

export function useWebMcp(): WebMcpValue {
  const value = useContext(WebMcpContext);
  if (!value) throw new Error('useWebMcp must be used inside <WebMcpProvider>');
  return value;
}