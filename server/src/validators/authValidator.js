import { z } from 'zod';
import { ROLES } from '../utils/constants.js';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const createUserSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128),
    role: z.enum(Object.values(ROLES)).default(ROLES.EMPLOYEE),
    employeeId: z
      .string()
      .regex(objectIdRegex, 'Invalid employeeId format')
      .nullable()
      .optional(),
  }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128),
  }),
};

export const updateUserStatusSchema = {
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid user id'),
  }),
  body: z.object({
    isActive: z.boolean(),
  }),
};

export const listUsersSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    role: z.enum(Object.values(ROLES)).optional(),
    search: z.string().trim().optional(),
  }),
};
