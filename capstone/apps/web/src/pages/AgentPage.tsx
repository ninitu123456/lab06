import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function AgentPage() {
  useDocumentTitle('Trợ lý WebMCP');

  return (
    <>
      <h1>Trợ lý WebMCP</h1>
      <p>Các công cụ WebMCP cho AI agent, luôn xin phép bạn trước khi thực hiện, sẽ hoàn thiện ở commit 11.</p>
    </>
  );
}