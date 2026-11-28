import mongoose from 'mongoose';
import { HOLIDAY_SCOPES, HOLIDAY_TYPES } from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const applicableToSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: Object.values(HOLIDAY_SCOPES),
      default: HOLIDAY_SCOPES.ALL,
    },
    brandIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Brand',
      },
    ],
    podIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Pod',
      },
    ],
  },
  { _id: false }
);

const holidaySchema = new mongoose.Schema(
  {
    holidayName: {
      type: String,
      required: [true, 'Holiday name is required'],
      trim: true,
    },
    date: {
      type: Date,
      required: [true, 'Holiday date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    holidayType: {
      type: String,
      enum: Object.values(HOLIDAY_TYPES),
      default: HOLIDAY_TYPES.NATIONAL,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    applicableTo: {
      type: applicableToSchema,
      default: () => ({ scope: HOLIDAY_SCOPES.ALL, brandIds: [], podIds: [] }),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

holidaySchema.index({ date: 1, holidayName: 1 }, { unique: true });
holidaySchema.index({ date: 1, isActive: 1 });

export const Holiday = mongoose.model('Holiday', holidaySchema);
