import { useId, useState, type FormEvent } from 'react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { usePulseDispatch } from '../state/pulseContext';
import type { PulseTool } from '../webmcp/tools';
import { useWebMcp } from '../webmcp/webMcpContext';

function annotationLabels(tool: PulseTool): string[] {
  const labels: string[] = [];
  if (tool.annotations.readOnlyHint) labels.push('Chỉ đọc');
  if (tool.annotations.consequentialHint) labels.push('Cần bạn đồng ý');
  if (tool.annotations.untrustedContentHint) labels.push('Có nội dung người dùng tạo');
  return labels;
}

export default function AgentPage() {
  useDocumentTitle('Trợ lý WebMCP');
  const { tools, supported } = useWebMcp();
  const announce = usePulseDispatch();
  const formId = useId();

  const [toolName, setToolName] = useState(tools[0]?.name ?? '');
  const [input, setInput] = useState(JSON.stringify(tools[0]?.example ?? {}, null, 2));
  const [output, setOutput] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const selected = tools.find((tool) => tool.name === toolName);

  function selectTool(name: string) {
    const tool = tools.find((candidate) => candidate.name === name);
    setToolName(name);
    setInput(JSON.stringify(tool?.example ?? {}, null, 2));
    setOutput(null);
  }

  async function handleRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || running) return;

    let parsedInput: unknown;
    try {
      parsedInput = JSON.parse(input.trim() || '{}');
    } catch {
      setOutput('Input không phải JSON hợp lệ.');
      announce({ type: 'announce', message: 'Input không phải JSON hợp lệ' });
      return;
    }

    setRunning(true);
    try {
      const result = await selected.execute(parsedInput);
      setOutput(JSON.stringify(result, null, 2));
      announce({
        type: 'announce',
        message: result.ok ? `Tool ${selected.name} chạy thành công` : `Tool ${selected.name} báo lỗi: ${result.error}`,
      });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="stack">
      <h1>Trợ lý WebMCP</h1>
      <p className="lead">
        Trang này khai báo công cụ cho AI agent chạy trong trình duyệt (WebMCP). Agent đọc được dữ liệu công khai,
        nhưng mọi thao tác ghi đều dừng lại chờ chính bạn bấm đồng ý.
      </p>

      <p className={`live-badge${supported ? ' live-badge--on' : ''}`}>
        {supported
          ? 'Trình duyệt hỗ trợ WebMCP: các tool bên dưới đã được đăng ký cho agent.'
          : 'Trình duyệt chưa hỗ trợ WebMCP (Chrome cần bật flag/origin trial). Bạn vẫn thử tool được ở sân thử bên dưới.'}
      </p>

      <section aria-labelledby="tools-heading">
        <h2 id="tools-heading">Các tool đang khai báo</h2>
        <ul className="tool-list">
          {tools.map((tool) => (
            <li key={tool.name} className="tool-card">
              <h3>
                <code>{tool.name}</code> · {tool.title}
              </h3>
              <p className="field__hint">{tool.description}</p>
              <p className="tag-row">
                {annotationLabels(tool).map((label) => (
                  <span key={label} className="badge">
                    {label}
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="stack" aria-labelledby="playground-heading">
        <h2 id="playground-heading">Sân thử: gọi tool như một agent</h2>
        <form id={formId} className="stack agent-playground" onSubmit={handleRun}>
          <div className="field">
            <label htmlFor={`${formId}-tool`}>Tool</label>
            <select id={`${formId}-tool`} value={toolName} onChange={(event) => selectTool(event.target.value)}>
              {tools.map((tool) => (
                <option key={tool.name} value={tool.name}>
                  {tool.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${formId}-input`}>Input (JSON)</label>
            <textarea
              id={`${formId}-input`}
              rows={5}
              spellCheck={false}
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <div className="form-actions">
            <button className="button" type="submit" aria-disabled={running}>
              {running ? 'Đang chạy…' : 'Chạy tool'}
            </button>
          </div>
        </form>

        {output ? (
          <figure className="agent-output">
            <figcaption>Kết quả trả về cho agent</figcaption>
            <pre tabIndex={0}>{output}</pre>
          </figure>
        ) : null}
      </section>
    </div>
  );
}