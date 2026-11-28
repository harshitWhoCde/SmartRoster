import mongoose from 'mongoose';
import { AVAILABILITY_STATUSES } from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const weekdayValidator = {
  validator: (days) =>
    Array.isArray(days) && days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  message: 'Days must be integers between 0 (Sunday) and 6 (Saturday)',
};

const preferencesSchema = new mongoose.Schema(
  {
    preferredWeeklyOffs: {
      type: [Number],
      default: [],
      validate: weekdayValidator,
    },
    maxConsecutiveWorkingDays: {
      type: Number,
      min: 1,
      max: 14,
      default: 6,
    },
    preferredShift: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const employeeSchema = new mongoose.Schema(
  {
    employeeCode: {
      type: String,
      required: [true, 'Employee code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    podId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pod',
      default: null,
    },
    designation: {
      type: String,
      trim: true,
      default: 'Operations Specialist',
    },
    skills: {
      type: [String],
      default: [],
      set: (values) =>
        Array.isArray(values)
          ? [...new Set(values.map((s) => String(s).trim().toUpperCase()).filter(Boolean))]
          : [],
    },
    availabilityStatus: {
      type: String,
      enum: Object.values(AVAILABILITY_STATUSES),
      default: AVAILABILITY_STATUSES.AVAILABLE,
    },
    defaultWeeklyOffs: {
      type: [Number],
      default: [0],
      validate: weekdayValidator,
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
  },
  { timestamps: true }
);

employeeSchema.index({ podId: 1, isActive: 1 });
employeeSchema.index({ isActive: 1, availabilityStatus: 1 });
employeeSchema.index({ fullName: 'text', employeeCode: 'text', email: 'text' });

export const Employee = mongoose.model('Employee', employeeSchema);
