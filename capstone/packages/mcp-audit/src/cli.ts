import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export interface LineAsker {
  ask: (question: string) => Promise<string>;
  close: () => void;
}

/** Hỏi theo dòng; chạy được khi gõ tay lẫn khi stdin là pipe. Hết input -> '' (= từ chối). */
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