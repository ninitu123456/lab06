import { v2 as cloudinary } from 'cloudinary';
import { MEDIA_RULES, type MediaKind } from './magicBytes.js';

/** Contract Slide 30: chữ ký sống tối đa 1 giờ (Cloudinary từ chối timestamp cũ hơn 3600s). */
export const SIGNATURE_TTL_SECONDS = 3600;

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
  resourceType: MediaKind;
  ttl: number;
}

export type SignMedia = (kind: MediaKind) => SignedUploadParams;

/**
 * Chỉ ký tham số do SERVER quyết định (folder + định dạng cho phép): client đổi folder/định dạng -> chữ ký sai.
 * api_sign_request là hàm thuần (không cần cloudinary.config) -> test được với secret giả.
 */
export function createCloudinarySigner(config: CloudinaryConfig, now: () => number = Date.now): SignMedia {
  return (kind) => {
    const timestamp = Math.round(now() / 1000);
    const folder = `${config.folder}/${kind}s`;
    const allowedFormats = MEDIA_RULES[kind].formats;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, allowed_formats: allowedFormats },
      config.apiSecret,
    );
    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey, // API key là public; API secret KHÔNG BAO GIỜ trả về.
      timestamp,
      signature,
      folder,
      allowedFormats,
      resourceType: kind,
      ttl: SIGNATURE_TTL_SECONDS,
    };
  };
}