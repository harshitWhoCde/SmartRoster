import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ObjectId format');

export const assignmentIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const listAssignmentsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    employeeId: objectIdSchema.optional(),
    brandId: objectIdSchema.optional(),
    processId: objectIdSchema.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  }),
};

const assignmentBodyBase = z.object({
  employeeId: objectIdSchema,
  brandId: objectIdSchema,
  processId: objectIdSchema,
  allocationPercentage: z.coerce.number().min(1).max(100).default(100),
  priority: z.coerce.number().int().min(1).default(1),
  isPrimary: z.boolean().default(false),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const createAssignmentSchema = {
  body: assignmentBodyBase.refine(
    (data) => !data.endDate || new Date(data.endDate) >= new Date(data.startDate),
    {
      message: 'End date cannot be earlier than start date',
      path: ['endDate'],
    }
  ),
};

export const updateAssignmentSchema = {
  params: z.object({ id: objectIdSchema }),
  body: assignmentBodyBase.partial(),
};
