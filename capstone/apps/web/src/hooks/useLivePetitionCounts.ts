import { useEffect, useState } from 'react';
import { PETITION_CHANNEL, SIGNATURE_EVENT } from '../lib/petitionApi';
import { subscribe } from '../lib/realtime';
import { PetitionSignatureEventSchema } from '../types/contracts';

/**
 * Số chữ ký real-time theo id petition.
 * Bộ đếm chỉ tăng -> sự kiện đến trễ/sai thứ tự (số nhỏ hơn) bị bỏ qua, không làm số "nhảy lùi".
 */
export function useLivePetitionCounts(): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(
    () =>
      subscribe(PETITION_CHANNEL, SIGNATURE_EVENT, (data) => {
        const parsed = PetitionSignatureEventSchema.safeParse(data);
        if (!parsed.success) return;
        const { id, signatureCount } = parsed.data;
        setCounts((previous) =>
          (previous[id] ?? -1) >= signatureCount ? previous : { ...previous, [id]: signatureCount },
        );
      }),
    [],
  );

  return counts;
}