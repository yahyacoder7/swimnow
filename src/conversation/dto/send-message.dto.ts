import { z } from 'zod';

/** Body for sending a message inside a conversation. */
export const SendMessageDtoSchema = z
  .object({
    content: z.string().trim().min(1),
  })
  .strict();

export type SendMessageDto = z.infer<typeof SendMessageDtoSchema>;
