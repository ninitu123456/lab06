import mongoose, { Schema, type Types } from 'mongoose';
import type { TelemetryFrame } from '../domain/reel.js';

const TelemetryFrameSchema = new Schema(
  {
    t: { type: Number, required: true },
    fps: { type: Number, required: true },
    recoilX: { type: Number, required: true },
    recoilY: { type: Number, required: true },
  },
  { _id: false },
);

const ReelSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    videoUrl: { type: String, required: true },
    posterUrl: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    durationSec: { type: Number, required: true },
    telemetry: { type: [TelemetryFrameSchema], default: [] },
    authorUid: { type: String, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

ReelSchema.index({ createdAt: -1 });

export interface LeanReel {
  _id: Types.ObjectId;
  title: string;
  videoUrl: string;
  posterUrl: string;
  width: number;
  height: number;
  durationSec: number;
  telemetry?: TelemetryFrame[];
  authorUid: string;
  createdAt: Date;
}

export const ReelModel = mongoose.model('Reel', ReelSchema);