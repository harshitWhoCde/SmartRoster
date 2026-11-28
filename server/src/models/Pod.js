import mongoose from 'mongoose';

const podSchema = new mongoose.Schema(
  {
    podName: {
      type: String,
      required: [true, 'Pod name is required'],
      unique: true,
      trim: true,
    },
    podCode: {
      type: String,
      required: [true, 'Pod code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    podLeadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    employeeIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

podSchema.index({ podLeadId: 1 });
podSchema.index({ isActive: 1 });

export const Pod = mongoose.model('Pod', podSchema);
