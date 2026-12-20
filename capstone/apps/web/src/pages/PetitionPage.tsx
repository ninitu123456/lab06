import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function PetitionPage() {
  useDocumentTitle('Petition');

  return (
    <>
      <h1>Petition</h1>
      <p>Ký tên với bộ đếm $inc nguyên tử, cập nhật real-time sẽ hoàn thiện ở commit 8.</p>
    </>
  );
}