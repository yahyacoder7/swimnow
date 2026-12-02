import { z } from 'zod';

export const CreateCommentDtoSchema = z
  .object({
    content: z.string().min(1, { message: 'Content is required' }),
  })
  .strict();

export type CreateCommentDto = z.infer<typeof CreateCommentDtoSchema>;
