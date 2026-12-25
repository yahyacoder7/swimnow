import { z } from 'zod';

/** Query params for paginating message history. */
export const GetMessagesQuerySchema = z
  .object({
    // How many messages to return (capped so one request can't load everything).
    take: z.coerce.number().int().min(1).max(100).default(50),
    // ID of the oldest message from the previous page; omit for the newest page.
    cursor: z.string().min(1).optional(),
  })
  .strict();

export type GetMessagesQueryDto = z.infer<typeof GetMessagesQuerySchema>;
