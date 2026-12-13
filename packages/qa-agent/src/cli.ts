import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export interface LineAsker {
  ask: (question: string) => Promise<string>;
  close: () => void;
}

/**
 * Hỏi đáp theo dòng, chạy được cả khi gõ tay (TTY) lẫn khi stdin là pipe/file.
 * Dùng async iterator của readline: các dòng tới TRƯỚC câu hỏi được xếp hàng chứ không bị mất,
 * và khi hết input (EOF) thì trả về '' (= từ chối) thay vì crash ERR_USE_AFTER_CLOSE.
 */
export function createLineAsker(input: Readable, output: Writable): LineAsker {
  const rl = createInterface({ input, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  return {
    ask: async (question) => {
      output.write(question);
      const next = await lines.next();
      const answer = next.done ? '' : String(next.value);
      output.write(`${answer}\n`);
      return answer;
    },
    close: () => rl.close(),
  };
}
