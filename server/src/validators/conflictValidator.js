import { z } from 'zod';
import {
  CONFLICT_RESOLUTION_STATUSES,
  CONFLICT_SEVERITIES,
  CONFLICT_TYPES,
} from '../utils/constants.js';

const objectIdRegex = /^[a-f\d]{24}$/i;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ObjectId format');

export const listConflictsSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    rosterId: objectIdSchema.optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2020).max(2100).optional(),
    severity: z.enum(Object.values(CONFLICT_SEVERITIES)).optional(),
    conflictType: z.enum(Object.values(CONFLICT_TYPES)).optional(),
    resolutionStatus: z.enum(Object.values(CONFLICT_RESOLUTION_STATUSES)).optional(),
    brandId: objectIdSchema.optional(),
  }),
};

export const resolveConflictSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      resolutionStatus: z.enum([
        CONFLICT_RESOLUTION_STATUSES.ACKNOWLEDGED,
        CONFLICT_RESOLUTION_STATUSES.RESOLVED,
        CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN,
      ]),
      resolutionNote: z.string().trim().max(500).optional().default(''),
    })
    .refine(
      (d) =>
        d.resolutionStatus !== CONFLICT_RESOLUTION_STATUSES.OVERRIDDEN ||
        d.resolutionNote.length >= 5,
      {
        message: 'A detailed override reason (min 5 characters) is required when overriding a conflict',
        path: ['resolutionNote'],
      }
    ),
};
