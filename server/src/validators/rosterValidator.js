import { z } from 'zod';
import { ROSTER_ENTRY_STATUSES } from '../utils/constants.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ObjectId format');
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const generateRosterSchema = {
  body: z.object({
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2020).max(2100),
    regenerate: z.boolean().optional().default(false),
    preserveManualEdits: z.boolean().optional().default(true),
  }),
};

export const getRosterQuerySchema = {
  query: z.object({
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    brandId: z.string().regex(objectIdRegex).optional(),
    processId: z.string().regex(objectIdRegex).optional(),
    podId: z.string().regex(objectIdRegex).optional(),
    employeeId: z.string().regex(objectIdRegex).optional(),
  }),
};

export const rosterIdParamSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
};

export const editRosterEntrySchema = {
  params: z.object({
    id: objectIdSchema,
  }),
  body: z.object({
    entryId: objectIdSchema.nullable().optional(),
    employeeId: objectIdSchema,
    date: z.string().min(1, 'Date is required'),
    status: z.enum(Object.values(ROSTER_ENTRY_STATUSES)),
    brandId: objectIdSchema.nullable().optional(),
    processId: objectIdSchema.nullable().optional(),
    shift: z
      .object({
        startTime: z.union([z.string().regex(timeRegex), z.literal('')]),
        endTime: z.union([z.string().regex(timeRegex), z.literal('')]),
      })
      .optional()
      .default({ startTime: '', endTime: '' }),
    overrideApproved: z.boolean().optional().default(false),
    allowPublishedEdit: z.boolean().optional().default(false),
    notes: z.string().trim().max(300).optional().default(''),
    reason: z.string().trim().max(300).optional().default(''),
  }),
};

export const revalidateAffectedSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
  body: z.object({
    entryId: objectIdSchema,
    replacementEmployeeId: objectIdSchema.nullable().optional(),
    autoAssignBestBackup: z.boolean().optional().default(false),
    allowPublishedEdit: z.boolean().optional().default(false),
    reason: z.string().trim().max(300).optional().default(''),
  }),
};
