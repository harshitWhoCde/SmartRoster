import mongoose from 'mongoose';
import { LEAVE_STATUSES, LEAVE_TYPES } from '../utils/constants.js';
import { toUtcMidnight } from '../utils/dateUtils.js';

const leaveSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee is required'],
    },
    leaveType: {
      type: String,
      enum: Object.values(LEAVE_TYPES),
      required: [true, 'Leave type is required'],
    },
    startDate: {
      type: Date,
      required: [true, 'Leave start date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    endDate: {
      type: Date,
      required: [true, 'Leave end date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: Object.values(LEAVE_STATUSES),
      default: LEAVE_STATUSES.PENDING,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewComments: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

leaveSchema.pre('validate', function validateLeaveDates(next) {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'Leave endDate cannot be earlier than startDate');
  }
  next();
});

leaveSchema.index({ employeeId: 1, status: 1, startDate: 1, endDate: 1 });
leaveSchema.index({ status: 1, startDate: 1 });

export const Leave = mongoose.model('Leave', leaveSchema);
