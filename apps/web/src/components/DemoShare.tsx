// PLANTED DEFECT (ci-gate-demo, DO NOT MERGE): <div onClick> làm nút — vi phạm WCAG 2.1.1/4.1.2.
export function DemoShare() {
  return <div className="share" onClick={() => undefined}>Chia sẻ</div>;
}
