import { Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import '../../src/App.css';
import { createFrameBatcher, type CreateTextBatcher } from '../../src/lib/frameBatcher';
import { InsideFeed, Isolated } from './streams';

declare global {
  /** Số lần React cập nhật giao diện từ lúc bắt đầu stream. */
  var commits: number;
}
globalThis.commits = 0;

/** Cách làm mà Slide 39 cảnh báo: mỗi đoạn chữ tới là một lần setState. */
const everyPiece: CreateTextBatcher = (render) => {
  let text = '';
  return {
    push: (piece) => {
      text += piece;
      render(text);
    },
    finish: () => render(text),
    cancel: () => {},
  };
};

const params = new URLSearchParams(location.search);
const createBatcher = params.get('batching') === 'frame' ? createFrameBatcher : everyPiece;

const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing');
// Không StrictMode: nó render hai lần nên làm lệch số đo.
createRoot(container).render(
  <main className="composer">
    <label htmlFor="typing">Ô người dùng đang gõ</label>
    <input id="typing" />
    <Profiler id="stream" onRender={() => (globalThis.commits += 1)}>
      {params.get('state') === 'feed' ? (
        <InsideFeed createBatcher={createBatcher} />
      ) : (
        <Isolated createBatcher={createBatcher} />
      )}
    </Profiler>
  </main>,
);
