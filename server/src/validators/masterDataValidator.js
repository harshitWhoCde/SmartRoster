import { z } from 'zod';
import { AVAILABILITY_STATUSES } from '../utils/constants.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ObjectId format');

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

// ---------------- EMPLOYEE ----------------
export const listEmployeesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().optional(),
    podId: objectIdSchema.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    availabilityStatus: z.enum(Object.values(AVAILABILITY_STATUSES)).optional(),
  }),
};

const employeeBodyBase = z.object({
  employeeCode: z.string().trim().min(2).max(30).toUpperCase(),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(30).optional().default(''),
  podId: objectIdSchema.nullable().optional(),
  designation: z.string().trim().max(100).optional().default('Operations Specialist'),
  skills: z.array(z.string().trim().min(1)).optional().default([]),
  availabilityStatus: z
    .enum(Object.values(AVAILABILITY_STATUSES))
    .optional()
    .default(AVAILABILITY_STATUSES.AVAILABLE),
  defaultWeeklyOffs: z
    .array(z.number().int().min(0).max(6))
    .optional()
    .default([0]),
  preferences: z
    .object({
      preferredWeeklyOffs: z.array(z.number().int().min(0).max(6)).optional().default([]),
      maxConsecutiveWorkingDays: z.number().int().min(1).max(14).optional().default(6),
      preferredShift: z.string().trim().optional().default(''),
      notes: z.string().trim().optional().default(''),
    })
    .optional(),
  joiningDate: z.string().min(1, 'Joining date is required'),
  isActive: z.boolean().optional().default(true),
});

export const createEmployeeSchema = { body: employeeBodyBase };
export const updateEmployeeSchema = {
  params: z.object({ id: objectIdSchema }),
  body: employeeBodyBase.partial(),
};

// ---------------- BRAND ----------------
export const listSimpleSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
};

export const createBrandSchema = {
  body: z.object({
    brandName: z.string().trim().min(2).max(100),
    brandCode: z.string().trim().min(2).max(30).toUpperCase(),
    description: z.string().trim().max(500).optional().default(''),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateBrandSchema = {
  params: z.object({ id: objectIdSchema }),
  body: createBrandSchema.body.partial(),
};

// ---------------- PROCESS ----------------
export const createProcessSchema = {
  body: z.object({
    processName: z.string().trim().min(2).max(100),
    processCode: z.string().trim().min(2).max(30).toUpperCase(),
    description: z.string().trim().max(500).optional().default(''),
    defaultMinimumStaff: z.coerce.number().int().min(0).optional().default(1),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updateProcessSchema = {
  params: z.object({ id: objectIdSchema }),
  body: createProcessSchema.body.partial(),
};

// ---------------- POD ----------------
export const createPodSchema = {
  body: z.object({
    podName: z.string().trim().min(2).max(100),
    podCode: z.string().trim().min(2).max(30).toUpperCase(),
    podLeadId: objectIdSchema.nullable().optional(),
    description: z.string().trim().max(500).optional().default(''),
    employeeIds: z.array(objectIdSchema).optional().default([]),
    isActive: z.boolean().optional().default(true),
  }),
};

export const updatePodSchema = {
  params: z.object({ id: objectIdSchema }),
  body: createPodSchema.body.partial(),
};

export const podMemberAddSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    employeeId: objectIdSchema,
  }),
};

export const podMemberRemoveSchema = {
  params: z.object({
    id: objectIdSchema,
    employeeId: objectIdSchema,
  }),
};
