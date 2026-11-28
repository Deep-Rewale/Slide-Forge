import { z } from 'zod';

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

/** `GET/DELETE /api/files/:fileId` and friends. */
export const fileIdParamSchema = z.object({
  fileId: z.string().regex(objectIdPattern, 'Invalid file id'),
});
