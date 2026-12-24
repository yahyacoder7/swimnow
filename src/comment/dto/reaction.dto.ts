import { z } from "zod";
import { ReactionType } from "../../generated/prisma/enums";

export const CreateReactionDtoSchema = z.object({
  reaction: z.enum(ReactionType) // values comes straight from the prisma enum
}).strict();

export type CreateReactionDto = z.infer<typeof CreateReactionDtoSchema>;
