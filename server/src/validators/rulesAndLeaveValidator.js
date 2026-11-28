import { z } from 'zod';
import {
  HOLIDAY_SCOPES,
  HOLIDAY_TYPES,
  LEAVE_STATUSES,
  LEAVE_TYPES,
  OPERATING_PATTERNS,
} from '../utils/constants.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ObjectId format');
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const ruleIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

// ---------------- WORKING RULES ----------------
export const listWorkingRulesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    brandId: objectIdSchema.optional(),
    processId: objectIdSchema.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
};

const requiredStaffByDaySchema = z
  .object({
    0: z.coerce.number().int().min(0).optional(),
    1: z.coerce.number().int().min(0).optional(),
    2: z.coerce.number().int().min(0).optional(),
    3: z.coerce.number().int().min(0).optional(),
    4: z.coerce.number().int().min(0).optional(),
    5: z.coerce.number().int().min(0).optional(),
    6: z.coerce.number().int().min(0).optional(),
  })
  .optional()
  .default({});

const workingRuleBase = z.object({
  brandId: objectIdSchema,
  processId: objectIdSchema,
  operatingPattern: z.enum(Object.values(OPERATING_PATTERNS)),
  workingDays: z.array(z.number().int().min(0).max(6)).min(1),
  includeSundays: z.boolean().default(false),
  includePublicHolidays: z.boolean().default(false),
  minimumStaffRequired: z.coerce.number().int().min(0).default(1),
  requiredStaffByDay: requiredStaffByDaySchema,
  shiftStartTime: z.string().regex(timeRegex, 'Use HH:mm 24-hour format').default('09:00'),
  shiftEndTime: z.string().regex(timeRegex, 'Use HH:mm 24-hour format').default('18:00'),
  effectiveFrom: z.string().min(1, 'effectiveFrom is required'),
  effectiveTo: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const createWorkingRuleSchema = {
  body: workingRuleBase
    .refine((d) => d.shiftStartTime !== d.shiftEndTime, {
      message: 'shiftEndTime cannot equal shiftStartTime',
      path: ['shiftEndTime'],
    })
    .refine(
      (d) => !d.effectiveTo || new Date(d.effectiveTo) >= new Date(d.effectiveFrom),
      {
        message: 'effectiveTo cannot be earlier than effectiveFrom',
        path: ['effectiveTo'],
      }
    ),
};

export const updateWorkingRuleSchema = {
  params: z.object({ id: objectIdSchema }),
  body: workingRuleBase.partial(),
};

// ---------------- LEAVES ----------------
export const listLeavesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    employeeId: objectIdSchema.optional(),
    status: z.enum(Object.values(LEAVE_STATUSES)).optional(),
    leaveType: z.enum(Object.values(LEAVE_TYPES)).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
  }),
};

export const createLeaveSchema = {
  body: z
    .object({
      employeeId: objectIdSchema.optional(),
      leaveType: z.enum(Object.values(LEAVE_TYPES)),
      startDate: z.string().min(1, 'Start date is required'),
      endDate: z.string().min(1, 'End date is required'),
      reason: z.string().trim().min(3, 'Reason is required').max(500),
    })
    .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
      message: 'End date cannot be earlier than start date',
      path: ['endDate'],
    }),
};

export const reviewLeaveSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    decision: z.enum([LEAVE_STATUSES.APPROVED, LEAVE_STATUSES.REJECTED]),
    reviewComments: z.string().trim().max(500).optional().default(''),
  }),
};

// ---------------- HOLIDAYS ----------------
export const listHolidaysSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    holidayType: z.enum(Object.values(HOLIDAY_TYPES)).optional(),
  }),
};

const holidayBase = z.object({
  holidayName: z.string().trim().min(2).max(120),
  date: z.string().min(1, 'Holiday date is required'),
  holidayType: z.enum(Object.values(HOLIDAY_TYPES)).default(HOLIDAY_TYPES.NATIONAL),
  description: z.string().trim().max(500).optional().default(''),
  applicableTo: z
    .object({
      scope: z.enum(Object.values(HOLIDAY_SCOPES)).default(HOLIDAY_SCOPES.ALL),
      brandIds: z.array(objectIdSchema).optional().default([]),
      podIds: z.array(objectIdSchema).optional().default([]),
    })
    .optional()
    .default({ scope: HOLIDAY_SCOPES.ALL, brandIds: [], podIds: [] }),
  isActive: z.boolean().default(true),
});

export const createHolidaySchema = { body: holidayBase };
export const updateHolidaySchema = {
  params: z.object({ id: objectIdSchema }),
  body: holidayBase.partial(),
};
