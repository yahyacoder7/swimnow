import { z } from 'zod';

/** Body for responding to a friend request. */
export const RespondFriendshipDtoSchema = z
  .object({
    // ACCEPT = become friends, REJECT = refuse the request.
    action: z.enum(['ACCEPT', 'REJECT']),
  })
  .strict();

export type RespondFriendshipDto = z.infer<typeof RespondFriendshipDtoSchema>;
