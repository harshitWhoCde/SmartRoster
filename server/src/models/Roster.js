import mongoose from 'mongoose';
import { ROSTER_ENTRY_STATUSES, ROSTER_STATUSES } from '../utils/constants.js';
import { formatDateKey, toUtcMidnight } from '../utils/dateUtils.js';

const shiftSchema = new mongoose.Schema(
  {
    startTime: { type: String, default: '' },
    endTime: { type: String, default: '' },
  },
  { _id: false }
);

const rosterEntrySchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    date: {
      type: Date,
      required: true,
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null,
    },
    processId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Process',
      default: null,
    },
    shift: {
      type: shiftSchema,
      default: () => ({ startTime: '', endTime: '' }),
    },
    status: {
      type: String,
      enum: Object.values(ROSTER_ENTRY_STATUSES),
      required: true,
    },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      default: null,
    },
    isManuallyEdited: {
      type: Boolean,
      default: false,
    },
    needsRevalidation: {
      type: Boolean,
      default: false,
    },
    overrideApproved: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

const summarySchema = new mongoose.Schema(
  {
    totalEntries: { type: Number, default: 0 },
    workingCount: { type: Number, default: 0 },
    weeklyOffCount: { type: Number, default: 0 },
    leaveCount: { type: Number, default: 0 },
    holidayCount: { type: Number, default: 0 },
    compOffCount: { type: Number, default: 0 },
    notRequiredCount: { type: Number, default: 0 },
    openConflictsCount: { type: Number, default: 0 },
    coveragePercentage: { type: Number, default: 0 },
  },
  { _id: false }
);

const rosterSchema = new mongoose.Schema(
  {
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
      min: 2020,
      max: 2100,
    },
    status: {
      type: String,
      enum: Object.values(ROSTER_STATUSES),
      default: ROSTER_STATUSES.DRAFT,
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    entries: {
      type: [rosterEntrySchema],
      default: [],
    },
    summary: {
      type: summarySchema,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

rosterSchema.pre('validate', function preventDuplicateEntries(next) {
  const seen = new Set();
  for (const entry of this.entries) {
    if (!entry.employeeId || !entry.date) continue;
    const key = [
      String(entry.employeeId),
      formatDateKey(entry.date),
      entry.brandId ? String(entry.brandId) : 'NONE',
      entry.processId ? String(entry.processId) : 'NONE',
    ].join('|');

    if (seen.has(key)) {
      this.invalidate(
        'entries',
        `Duplicate roster entry detected for key ${key}`
      );
      break;
    }
    seen.add(key);
  }
  next();
});

rosterSchema.index({ month: 1, year: 1 }, { unique: true });
rosterSchema.index({ status: 1 });
rosterSchema.index({ 'entries.employeeId': 1, 'entries.date': 1 });

export const Roster = mongoose.model('Roster', rosterSchema);
