import mongoose from 'mongoose';

const processSchema = new mongoose.Schema(
  {
    processName: {
      type: String,
      required: [true, 'Process name is required'],
      unique: true,
      trim: true,
    },
    processCode: {
      type: String,
      required: [true, 'Process code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    defaultMinimumStaff: {
      type: Number,
      min: 0,
      default: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

processSchema.index({ isActive: 1 });

export const Process = mongoose.model('Process', processSchema);
