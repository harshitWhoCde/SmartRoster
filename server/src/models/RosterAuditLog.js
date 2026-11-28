import mongoose from 'mongoose';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const rosterAuditLogSchema = new mongoose.Schema(
  {
    rosterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Roster',
      required: true,
    },
    action: {
      type: String,
      enum: Object.values(AUDIT_ACTIONS),
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    date: {
      type: Date,
      default: null,
      set: (val) => (val ? toUtcMidnight(val) : null),
    },
    affectedEmployeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    previousState: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newState: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

rosterAuditLogSchema.index({ rosterId: 1, createdAt: -1 });
rosterAuditLogSchema.index({ affectedEmployeeId: 1, createdAt: -1 });

export const RosterAuditLog = mongoose.model('RosterAuditLog', rosterAuditLogSchema);
