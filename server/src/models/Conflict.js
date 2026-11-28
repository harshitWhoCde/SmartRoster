import mongoose from 'mongoose';
import {
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
} from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const conflictSchema = new mongoose.Schema(
  {
    rosterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Roster',
      required: true,
    },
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
    conflictType: {
      type: String,
      enum: Object.values(CONFLICT_TYPES),
      required: true,
    },
    severity: {
      type: String,
      enum: Object.values(CONFLICT_SEVERITIES),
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
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    explanation: {
      type: String,
      required: true,
      trim: true,
    },
    suggestedAction: {
      type: String,
      trim: true,
      default: '',
    },
    suggestedReplacementIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    resolutionStatus: {
      type: String,
      enum: Object.values(CONFLICT_RESOLUTION_STATUSES),
      default: CONFLICT_RESOLUTION_STATUSES.OPEN,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

conflictSchema.index({ rosterId: 1, resolutionStatus: 1, severity: 1 });
conflictSchema.index({ month: 1, year: 1, date: 1 });
conflictSchema.index({ brandId: 1, processId: 1 });
conflictSchema.index({ employeeId: 1 });

export const Conflict = mongoose.model('Conflict', conflictSchema);
