/**
 * Kiểu tối thiểu cho WebMCP (chưa có trong lib.dom của TypeScript).
 * Spec hiện tại: document.modelContext.registerTool(tool, { signal }).
 * Bản cũ: navigator.modelContext + unregisterTool + agent.requestUserInteraction.
 */
export interface ToolAnnotations {
  /** Tool chỉ đọc, không đổi trạng thái. */
  readOnlyHint?: boolean;
  /** Thao tác quan trọng / không hoàn tác: trình duyệt có thể tự hỏi xác nhận. */
  consequentialHint?: boolean;
  /** Kết quả chứa nội dung do người dùng tạo -> agent phải coi là dữ liệu, không phải lệnh. */
  untrustedContentHint?: boolean;
}

/** Đối số thứ 2 của execute(): agent/trình duyệt truyền vào (mọi field đều có thể vắng). */
export interface WebMcpClient {
  signal?: AbortSignal;
  requestUserInteraction?: <T>(callback: () => Promise<T>) => Promise<T>;
}

export interface WebMcpToolDescriptor {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: ToolAnnotations;
  execute: (input: unknown, client?: WebMcpClient) => Promise<unknown>;
}

export interface ModelContext {
  registerTool(tool: WebMcpToolDescriptor, options?: { signal?: AbortSignal }): Promise<void> | void;
  unregisterTool?(name: string): void;
}

/** Feature detection: trình duyệt chưa hỗ trợ WebMCP -> null (app vẫn chạy bình thường). */
export function getModelContext(): ModelContext | null {
  if (typeof document === 'undefined') return null;
  const fromDocument = (document as Document & { modelContext?: ModelContext }).modelContext;
  const fromNavigator = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  return fromDocument ?? fromNavigator ?? null;
}