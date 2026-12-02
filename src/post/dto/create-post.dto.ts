import { z } from 'zod';

export const CreatePostDtoSchema = z.object({
    content: z.string().min(1, { message: 'Content is required' }),
}).strict();

export type CreatePostDto = z.infer<typeof CreatePostDtoSchema>;
