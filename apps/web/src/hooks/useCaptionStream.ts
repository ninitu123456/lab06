import { useEffect, useRef, useState } from 'react';
import { CaptionDraftSchema, streamCaption } from '../lib/captionStream';
import { createFrameBatcher, type CreateTextBatcher } from '../lib/frameBatcher';

type Status = 'idle' | 'writing' | 'done' | 'error';

/** Trạng thái của một lần xin gợi ý. `createBatcher` quyết định khi nào chữ mới được đưa vào React. */
export function useCaptionStream(getIdToken: () => Promise<string>, createBatcher: CreateTextBatcher = createFrameBatcher) {
  const [status, setStatus] = useState<Status>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);

  // Rời màn hình khi đang viết: ngắt kết nối để server ngừng gọi model.
  useEffect(() => () => active.current?.abort(), []);

  const reset = () => {
    active.current?.abort();
    active.current = null;
    setStatus('idle');
    setText('');
    setError(null);
  };

  const start = async (rawDraft: string) => {
    reset();
    const draft = CaptionDraftSchema.safeParse(rawDraft);
    if (!draft.success) {
      setError(draft.error.issues[0]?.message ?? 'Mô tả không hợp lệ');
      setStatus('error');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setStatus('writing');
    const batcher = createBatcher(setText);
    try {
      await streamCaption(draft.data, await getIdToken(), batcher.push, controller.signal);
      if (controller.signal.aborted) return;
      batcher.finish();
      setStatus('done');
    } catch (failure) {
      batcher.cancel();
      if (controller.signal.aborted) return; // người dùng bấm Dừng, hoặc đã bắt đầu lần khác
      // Bỏ phần đã viết: câu bị cụt không nên trông như một gợi ý dùng được.
      setText('');
      setError(failure instanceof Error ? failure.message : 'Chưa viết được gợi ý. Hãy thử lại.');
      setStatus('error');
    }
  };

  return { status, text, error, start, reset };
}
