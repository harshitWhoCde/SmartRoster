import mongoose from 'mongoose';
import { OPERATING_PATTERNS } from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const timeFormatValidator = {
  validator: (val) => /^([01]\d|2[0-3]):[0-5]\d$/.test(val),
  message: 'Time must be in 24-hour HH:mm format',
};

const requiredStaffByDaySchema = new mongoose.Schema(
  {
    0: { type: Number, min: 0, default: undefined },
    1: { type: Number, min: 0, default: undefined },
    2: { type: Number, min: 0, default: undefined },
    3: { type: Number, min: 0, default: undefined },
    4: { type: Number, min: 0, default: undefined },
    5: { type: Number, min: 0, default: undefined },
    6: { type: Number, min: 0, default: undefined },
  },
  { _id: false }
);

const workingRuleSchema = new mongoose.Schema(
  {
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      required: [true, 'Brand is required'],
    },
    processId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Process',
      required: [true, 'Process is required'],
    },
    operatingPattern: {
      type: String,
      enum: Object.values(OPERATING_PATTERNS),
      default: OPERATING_PATTERNS.WEEKDAYS_EXCEPT_PUBLIC_HOLIDAYS,
      required: true,
    },
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5],
      validate: {
        validator: (days) =>
          Array.isArray(days) &&
          days.length > 0 &&
          days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'workingDays must contain valid weekday integers (0-6)',
      },
    },
    includeSundays: {
      type: Boolean,
      default: false,
    },
    includePublicHolidays: {
      type: Boolean,
      default: false,
    },
    minimumStaffRequired: {
      type: Number,
      min: [0, 'Minimum staff required cannot be negative'],
      default: 1,
      required: true,
    },
    requiredStaffByDay: {
      type: requiredStaffByDaySchema,
      default: () => ({}),
    },
    shiftStartTime: {
      type: String,
      default: '09:00',
      required: true,
      validate: timeFormatValidator,
    },
    shiftEndTime: {
      type: String,
      default: '18:00',
      required: true,
      validate: timeFormatValidator,
    },
    effectiveFrom: {
      type: Date,
      required: [true, 'effectiveFrom date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    effectiveTo: {
      type: Date,
      default: null,
      set: (val) => (val ? toUtcMidnight(val) : null),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

workingRuleSchema.pre('validate', function validateRule(next) {
  if (this.effectiveFrom && this.effectiveTo && this.effectiveTo < this.effectiveFrom) {
    this.invalidate('effectiveTo', 'effectiveTo cannot be earlier than effectiveFrom');
  }
  if (this.shiftStartTime === this.shiftEndTime) {
    this.invalidate('shiftEndTime', 'shiftEndTime cannot equal shiftStartTime');
  }
  next();
});

workingRuleSchema.index({ brandId: 1, processId: 1, isActive: 1 });
workingRuleSchema.index({ effectiveFrom: 1, effectiveTo: 1 });

export const WorkingRule = mongoose.model('WorkingRule', workingRuleSchema);
