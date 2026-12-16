import { CaptionSuggestion } from '../../src/components/CaptionSuggestion';
import { useCaptionStream } from '../../src/hooks/useCaptionStream';
import type { CreateTextBatcher } from '../../src/lib/frameBatcher';

interface StreamProps {
  createBatcher: CreateTextBatcher;
}

/** Một bảng tin dài sau vài lần cuộn. */
const POST_IDS = Array.from({ length: 300 }, (_, index) => `post-${index}`);

const getDraft = () => 'bản nháp đủ dài';
const getIdToken = async () => 'e2e';

/** Đúng component của app: state nằm trong chính nó, mỗi lần cập nhật chỉ vẽ lại một đoạn chữ. */
export const Isolated = ({ createBatcher }: StreamProps) => (
  <CaptionSuggestion
    getDraft={getDraft}
    getIdToken={getIdToken}
    onAccept={() => {}}
    disabled={false}
    createBatcher={createBatcher}
  />
);

const Card = ({ id }: { id: string }) => (
  <li className="post-card">
    <header className="post-card__header">
      <h3 className="post-card__author">Người đăng {id}</h3>
      <time>12:00</time>
    </header>
    <p className="post-card__caption">Bằng chứng {id}</p>
  </li>
);

/** Lỗi thiết kế hay gặp: state của stream nằm ở component cha, nên mỗi lần cập nhật vẽ lại cả bảng tin. */
export function InsideFeed({ createBatcher }: StreamProps) {
  const { text, status, start } = useCaptionStream(getIdToken, createBatcher);
  return (
    <>
      <button type="button" onClick={() => void start(getDraft())}>
        Gợi ý mô tả bằng AI
      </button>
      <p role="status">{status === 'writing' && 'AI đang viết gợi ý…'}</p>
      <p className="suggestion__text">{text}</p>
      <ul className="post-stream__list">
        {POST_IDS.map((id) => (
          <Card key={id} id={id} />
        ))}
      </ul>
    </>
  );
}
