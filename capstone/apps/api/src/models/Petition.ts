import mongoose, { Schema, type Types } from 'mongoose';

const PetitionSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    description: { type: String, default: '', maxlength: 2000 },
    goal: { type: Number, required: true, min: 1 },
    signatureCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

const SignatureSchema = new Schema(
  {
    petitionId: { type: Schema.Types.ObjectId, ref: 'Petition', required: true },
    uid: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Chốt chặn ký trùng ở tầng DB: 2 request đồng thời của cùng 1 người -> 1 cái nhận lỗi E11000.
SignatureSchema.index({ petitionId: 1, uid: 1 }, { unique: true });

export interface LeanPetition {
  _id: Types.ObjectId;
  title: string;
  description: string;
  goal: number;
  signatureCount: number;
}

export const PetitionModel = mongoose.model('Petition', PetitionSchema);
export const SignatureModel = mongoose.model('Signature', SignatureSchema);