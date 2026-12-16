import { stdout } from 'node:process';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

export interface LineAsker {
  ask: (question: string) => Promise<string>;
  close: () => void;
}

/**
 * Hỏi đáp theo dòng, chạy được cả khi gõ tay (TTY) lẫn khi stdin là pipe/file.
 * Async iterator của readline: dòng tới TRƯỚC câu hỏi được xếp hàng, không bị mất;
 * hết input (EOF) -> '' (= từ chối) thay vì crash ERR_USE_AFTER_CLOSE.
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

/** Chỉ "y" / "yes" (không phân biệt hoa thường) mới là đồng ý. Mọi thứ khác = từ chối. */
export function isYes(answer: string): boolean {
  return ['y', 'yes'].includes(answer.trim().toLowerCase());
}

/** Dòng hiển thị cho người dùng CLI. Agent không phải stdio server nên stdout ở đây không phải kênh JSON-RPC. */
export function print(text: string): void {
  stdout.write(`${text}\n`);
}
