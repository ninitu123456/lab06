export const PETITION_CHANNEL = 'pulse-petitions';
export const SIGNATURE_EVENT = 'signature.count';

export interface PetitionRecord {
  _id: string;
  title: string;
  description: string;
  signatureCount: number;
  goal: number;
}

export type SignResult =
  | { status: 'signed'; petition: PetitionRecord }
  | { status: 'duplicate' }
  | { status: 'not_found' };

/** Petition mặc định, tạo 1 lần khi server khởi động (upsert theo slug -> chạy lại không nhân bản). */
export const DEFAULT_PETITION = {
  slug: 'justice-for-himass-tan-vuu',
  title: '#JusticeForHimassTanVuu: công khai toàn bộ bằng chứng trận chung kết',
  description:
    'Yêu cầu ban tổ chức công bố đầy đủ video góc máy, log telemetry và biên bản trọng tài của trận chung kết S3T để cộng đồng tự kiểm chứng.',
  goal: 1000,
} as const;