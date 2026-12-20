import type { ReelRecord, ReelSummary } from '../domain/reel.js';
import { ReelModel, type LeanReel } from '../models/Reel.js';
import type { ReelRepository } from './reelRepository.js';

function toSummary(doc: LeanReel): ReelSummary {
  return {
    _id: doc._id.toString(),
    title: doc.title,
    videoUrl: doc.videoUrl,
    posterUrl: doc.posterUrl,
    width: doc.width,
    height: doc.height,
    durationSec: doc.durationSec,
    authorUid: doc.authorUid,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toRecord(doc: LeanReel): ReelRecord {
  return {
    ...toSummary(doc),
    telemetry: (doc.telemetry ?? []).map(({ t, fps, recoilX, recoilY }) => ({ t, fps, recoilX, recoilY })),
  };
}

export function createMongoReelRepository(): ReelRepository {
  return {
    async list() {
      // Projection: không kéo mảng telemetry nặng qua mạng khi chỉ cần danh sách.
      const docs = await ReelModel.find().select('-telemetry').sort({ createdAt: -1 }).limit(30).lean<LeanReel[]>();
      return docs.map(toSummary);
    },

    async findById(id) {
      const doc = await ReelModel.findById(id).lean<LeanReel>();
      return doc ? toRecord(doc) : null;
    },

    async create(input, authorUid) {
      const created = await ReelModel.create({ ...input, authorUid });
      return toRecord(created.toObject<LeanReel>());
    },

    async remove(id) {
      return (await ReelModel.findByIdAndDelete(id)) !== null;
    },
  };
}