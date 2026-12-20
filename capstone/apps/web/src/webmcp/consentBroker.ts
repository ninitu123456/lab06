import type { WebMcpClient } from './modelContext';

export interface ConsentPrompt {
  title: string;
  details: string[];
  confirmLabel: string;
}

export interface PendingConsent extends ConsentPrompt {
  id: number;
}

interface Entry extends PendingConsent {
  resolve: (approved: boolean) => void;
}

export interface ConsentBroker {
  /** Xin phép người dùng; resolve true/false. Huỷ qua signal -> false. */
  request(prompt: ConsentPrompt, signal?: AbortSignal): Promise<boolean>;
  respond(id: number, approved: boolean): void;
  subscribe(listener: () => void): () => void;
  getSnapshot(): PendingConsent | null;
}

/**
 * Hàng đợi xin phép: mỗi lúc chỉ hiện 1 dialog, yêu cầu sau chờ yêu cầu trước được trả lời.
 * Tách khỏi React (subscribe/getSnapshot cho useSyncExternalStore) -> test được bằng Vitest.
 */
export function createConsentBroker(): ConsentBroker {
  let current: Entry | null = null;
  let snapshot: PendingConsent | null = null;
  const queue: Entry[] = [];
  const listeners = new Set<() => void>();
  let nextId = 1;

  const emit = () => {
    for (const listener of listeners) listener();
  };

  function advance() {
    if (current) return;
    current = queue.shift() ?? null;
    snapshot = current
      ? { id: current.id, title: current.title, details: current.details, confirmLabel: current.confirmLabel }
      : null;
    emit();
  }

  function settle(id: number, approved: boolean) {
    if (current?.id === id) {
      const answered = current;
      current = null;
      answered.resolve(approved);
      advance();
      return;
    }
    const index = queue.findIndex((entry) => entry.id === id);
    if (index >= 0) queue.splice(index, 1)[0]?.resolve(false);
  }

  return {
    request(prompt, signal) {
      return new Promise<boolean>((resolve) => {
        if (signal?.aborted) {
          resolve(false);
          return;
        }
        const entry: Entry = { ...prompt, id: nextId++, resolve };
        signal?.addEventListener('abort', () => settle(entry.id, false), { once: true });
        queue.push(entry);
        advance();
      });
    },
    respond: settle,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
  };
}

/** Broker dùng chung cho cả app (1 dialog duy nhất). */
export const consentBroker = createConsentBroker();

/**
 * Cổng xin phép cho MỌI tool ghi.
 * - Agent truyền requestUserInteraction (spec WebMCP) -> bọc dialog trong đó để agent/trình duyệt biết
 *   tool đang chờ người dùng.
 * - Không có -> vẫn hiện dialog. Không bao giờ tự đồng ý.
 */
export function requestConsent(
  broker: ConsentBroker,
  prompt: ConsentPrompt,
  client?: WebMcpClient,
): Promise<boolean> {
  const ask = () => broker.request(prompt, client?.signal);
  return client?.requestUserInteraction ? client.requestUserInteraction(ask) : ask();
}