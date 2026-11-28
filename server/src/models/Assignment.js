import mongoose from 'mongoose';
import { toUtcMidnight } from '../utils/dateUtils.js';

const assignmentSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee is required'],
    },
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
    allocationPercentage: {
      type: Number,
      min: [1, 'Allocation percentage must be at least 1'],
      max: [100, 'Allocation percentage cannot exceed 100'],
      default: 100,
    },
    priority: {
      type: Number,
      min: [1, 'Priority must be >= 1'],
      default: 1,
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
    startDate: {
      type: Date,
      required: [true, 'Assignment start date is required'],
      set: (val) => (val ? toUtcMidnight(val) : val),
    },
    endDate: {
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

assignmentSchema.pre('validate', function validateDateRange(next) {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'Assignment endDate cannot be earlier than startDate');
  }
  next();
});

// Prevent exact duplicate active ongoing assignments on the same employee + brand + process + startDate
assignmentSchema.index(
  { employeeId: 1, brandId: 1, processId: 1, startDate: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
assignmentSchema.index({ brandId: 1, processId: 1, isActive: 1 });
assignmentSchema.index({ employeeId: 1, isActive: 1 });

export const Assignment = mongoose.model('Assignment', assignmentSchema);
