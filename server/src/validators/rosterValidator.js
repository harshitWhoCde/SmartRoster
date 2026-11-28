import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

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
    id: z.string().regex(objectIdRegex, 'Invalid roster id'),
  }),
};
