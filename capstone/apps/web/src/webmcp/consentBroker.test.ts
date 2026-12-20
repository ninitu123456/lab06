import { describe, expect, it, vi } from 'vitest';
import { createConsentBroker, requestConsent } from './consentBroker';

const prompt = { title: 'Ký petition?', details: ['Petition A'], confirmLabel: 'Ký' };

describe('createConsentBroker', () => {
  it('shows one pending prompt and resolves with the user answer', async () => {
    const broker = createConsentBroker();
    const answer = broker.request(prompt);
    const pending = broker.getSnapshot();
    expect(pending).toMatchObject(prompt);

    broker.respond(pending?.id ?? -1, true);
    await expect(answer).resolves.toBe(true);
    expect(broker.getSnapshot()).toBeNull();
  });

  it('queues a second request until the first one is answered', async () => {
    const broker = createConsentBroker();
    const first = broker.request(prompt);
    const second = broker.request({ ...prompt, title: 'Yêu cầu 2' });
    expect(broker.getSnapshot()?.title).toBe('Ký petition?');

    broker.respond(broker.getSnapshot()?.id ?? -1, false);
    await expect(first).resolves.toBe(false);
    expect(broker.getSnapshot()?.title).toBe('Yêu cầu 2');

    broker.respond(broker.getSnapshot()?.id ?? -1, true);
    await expect(second).resolves.toBe(true);
  });

  it('an aborted request resolves false and closes the dialog', async () => {
    const broker = createConsentBroker();
    const controller = new AbortController();
    const answer = broker.request(prompt, controller.signal);
    controller.abort();
    await expect(answer).resolves.toBe(false);
    expect(broker.getSnapshot()).toBeNull();
  });

  it('notifies subscribers', () => {
    const broker = createConsentBroker();
    const listener = vi.fn();
    broker.subscribe(listener);
    void broker.request(prompt);
    expect(listener).toHaveBeenCalled();
  });
});

describe('requestConsent', () => {
  it('wraps the dialog in client.requestUserInteraction when the agent provides it', async () => {
    const broker = createConsentBroker();
    // Hàm generic thật thay cho vi.fn(): Mock không giữ được chữ ký <T> (TS2322).
    let interactionCalls = 0;
    const requestUserInteraction = <T,>(callback: () => Promise<T>): Promise<T> => {
      interactionCalls += 1;
      return callback();
    };
    const answer = requestConsent(broker, prompt, { requestUserInteraction });

    expect(interactionCalls).toBe(1);
    broker.respond(broker.getSnapshot()?.id ?? -1, true);
    await expect(answer).resolves.toBe(true);
  });

  it('still asks the user when the agent provides nothing', async () => {
    const broker = createConsentBroker();
    const answer = requestConsent(broker, prompt);
    expect(broker.getSnapshot()).not.toBeNull();
    broker.respond(broker.getSnapshot()?.id ?? -1, false);
    await expect(answer).resolves.toBe(false);
  });
});