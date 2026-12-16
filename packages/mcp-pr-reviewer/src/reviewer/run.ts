import { PrDiffSchema, GET_PR_DIFF } from '../tools/getPrDiff.js';
import { log } from '../log.js';
import { reviewWithGemini } from './gemini.js';
import { findMeasuredIssues, takeSnapshot, type Snapshot } from './measurements.js';
import { renderReview } from './reviewTable.js';
import type { Toolbox } from './toolbox.js';

export interface RunOptions {
  toolbox: Toolbox;
  pullNumber: number;
  headUrl: string;
  baseUrl?: string;
  gemini?: { apiKey: string; model: string; baseUrl?: string };
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

/**
 * Đo trước, hỏi model sau. Số đo của bản sau PR là bắt buộc; thiếu bản gốc hoặc thiếu model
 * thì bảng vẫn được tạo, kèm ghi chú nói rõ phần nào không có.
 */
export async function runReview({ toolbox, pullNumber, headUrl, baseUrl, gemini }: RunOptions): Promise<string> {
  const notes: string[] = [];
  const diff = await toolbox.call(GET_PR_DIFF, { pull_number: pullNumber });
  if (diff.isError) throw new Error(diff.text);
  const { head_sha, files, skipped } = PrDiffSchema.parse(diff.structured);

  const head = await takeSnapshot(toolbox, headUrl);
  let base: Snapshot | undefined;
  if (baseUrl) {
    base = await takeSnapshot(toolbox, baseUrl).catch((error: unknown) => {
      log(`base preview not measured: ${reasonOf(error)}`);
      return undefined;
    });
  }
  if (!base) notes.push('Không đo được bản trước PR nên chưa kết luận được lỗi nào là regression.');

  const measurements = base ? { head, base } : { head };
  const issues = findMeasuredIssues(measurements);

  let ai: { model: string; review: Awaited<ReturnType<typeof reviewWithGemini>> } | undefined;
  if (gemini) {
    const previewUrls = base && baseUrl ? [headUrl, baseUrl] : [headUrl];
    try {
      ai = { model: gemini.model, review: await reviewWithGemini({ ...gemini, toolbox, pullNumber, previewUrls, issues }) };
    } catch (error) {
      log(`Gemini step failed: ${reasonOf(error)}`);
      notes.push('Bước phân tích bằng Gemini bị lỗi. Bảng chỉ có phần đo bằng axe và Chrome.');
    }
  } else {
    notes.push('Chưa cấu hình GEMINI_API_KEY nên bước phân tích bằng Gemini được bỏ qua. Bảng chỉ có phần đo bằng axe và Chrome.');
  }

  const changedPaths = [...files, ...skipped].map((file) => file.path);
  return renderReview({ headSha: head_sha, changedPaths, measurements, issues, notes, ...(ai ? { ai } : {}) });
}
