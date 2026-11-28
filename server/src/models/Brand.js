import mongoose from 'mongoose';

const brandSchema = new mongoose.Schema(
  {
    brandName: {
      type: String,
      required: [true, 'Brand name is required'],
      unique: true,
      trim: true,
    },
    brandCode: {
      type: String,
      required: [true, 'Brand code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

brandSchema.index({ isActive: 1 });

export const Brand = mongoose.model('Brand', brandSchema);
