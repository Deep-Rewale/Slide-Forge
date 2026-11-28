import { z } from 'zod';
import { PROJECT_STATUSES } from '../config/constants.js';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters')
    .max(100, 'Project name must be 100 characters or fewer'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer')
    .optional()
    .default(''),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
});

export const idParamSchema = z.object({
  id: z.string().regex(objectIdPattern, 'Invalid resource id'),
});
