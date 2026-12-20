import { useEffect, useRef, useSyncExternalStore, type MouseEvent } from 'react';
import { consentBroker } from './consentBroker';
import '../styles/agent.css';

/**
 * Dialog xin phép DUY NHẤT của app (native <dialog> + showModal: bẫy focus, nền inert).
 * - Focus mặc định vào "Từ chối": lỡ Enter cũng không đồng ý nhầm.
 * - Esc = từ chối.
 * - "Đồng ý" chỉ nhận click THẬT của người (event.isTrusted): script trong trang
 *   gọi button.click() không thể tự duyệt hộ.
 */
export function ConsentDialog() {
  const pending = useSyncExternalStore(consentBroker.subscribe, consentBroker.getSnapshot, () => null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pending && !dialog.open) dialog.showModal();
    if (!pending && dialog.open) dialog.close();
  }, [pending]);

  const answer = (approved: boolean) => {
    if (pending) consentBroker.respond(pending.id, approved);
  };

  const handleApprove = (event: MouseEvent<HTMLButtonElement>) => {
    if (!event.nativeEvent.isTrusted) return;
    answer(true);
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog consent-dialog"
      aria-labelledby="consent-title"
      aria-describedby="consent-details"
      onCancel={(event) => {
        event.preventDefault();
        answer(false);
      }}
    >
      {pending ? (
        <div key={pending.id} className="stack">
          <p className="consent-dialog__eyebrow">Yêu cầu từ trợ lý AI (WebMCP)</p>
          <h2 id="consent-title">{pending.title}</h2>
          <ul id="consent-details" className="consent-dialog__details">
            {pending.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
          <p className="field__hint">Trợ lý không thể tự xác nhận. Thao tác chỉ diễn ra khi chính bạn bấm đồng ý.</p>
          <div className="form-actions">
            <button className="button button--ghost" type="button" autoFocus onClick={() => answer(false)}>
              Từ chối
            </button>
            <button className="button" type="button" onClick={handleApprove}>
              {pending.confirmLabel}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}