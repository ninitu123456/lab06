import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function TrackerPage() {
  useDocumentTitle('Man Dan FC Tracker');

  return (
    <>
      <h1>Man Dan FC Crisis Tracker</h1>
      <p>Chuỗi thua, bảng xếp hạng và phản ứng fan sẽ hoàn thiện ở commit 10.</p>
    </>
  );
}