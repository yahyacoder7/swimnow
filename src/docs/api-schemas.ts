import { z } from 'zod';
import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiResponse, type SchemaObject } from '@nestjs/swagger';

/**
 * Shared OpenAPI helpers for all controllers.
 *
 * Request bodies are generated directly from the Zod DTO schemas with
 * `z.toJSONSchema()`, so Swagger docs can never drift from real validation.
 * Response shapes are described with Zod schemas the same way (as JSON, with
 * ISO date strings), giving the frontend team exact field names and examples.
 */

/** Converts a Zod schema into an OpenAPI SchemaObject. */
export function toOpenApiSchema<T extends z.ZodType>(schema: T): SchemaObject {
  const { $schema: _schema, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest as SchemaObject;
}

const IsoDate = z
  .string()
  .meta({ format: 'date-time', example: '2026-12-25T17:32:01.215Z' });
const Id = z.string().meta({ example: 'cmy39plpa0000zova2bqebmyw' });
const PhotoUrl = z
  .string()
  .nullable()
  .meta({ example: 'http://localhost:9000/avatars/cmy39plpa0000zova2bqebmyw/abc.jpg' });

/** Reusable response schemas — field-for-field matches the service return values. */
export const ResponseSchemas = {
  PublicProfile: z.object({
    id: Id,
    firstName: z.string(),
    lastName: z.string(),
    profilePhoto: PhotoUrl,
  }),

  // POST /auth/register — raw MinIO keys, no updatedAt, no password.
  RegisteredUser: z.object({
    id: Id,
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
    bio: z.string().nullable(),
    profilePhoto: z.string().nullable(),
    coverPhoto: z.string().nullable(),
    createdAt: IsoDate,
  }),

  // POST /auth/login — raw MinIO keys, includes updatedAt.
  LoginUser: z.object({
    id: Id,
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
    bio: z.string().nullable(),
    profilePhoto: z.string().nullable(),
    coverPhoto: z.string().nullable(),
    createdAt: IsoDate,
    updatedAt: IsoDate,
  }),

  // GET /auth/me — photos hydrated to public URLs, no updatedAt.
  MeUser: z.object({
    id: Id,
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
    bio: z.string().nullable(),
    profilePhoto: PhotoUrl,
    coverPhoto: PhotoUrl,
    createdAt: IsoDate,
  }),

  // GET/PATCH/DELETE /users... — hydrated photos, no firstName/lastName/updatedAt.
  HydratedSelfUser: z.object({
    id: Id,
    email: z.string().email(),
    bio: z.string().nullable(),
    profilePhoto: PhotoUrl,
    coverPhoto: PhotoUrl,
    createdAt: IsoDate,
  }),

  PostBase: z.object({
    id: Id,
    userId: Id,
    content: z.string(),
    createdAt: IsoDate,
    updatedAt: IsoDate,
  }),

  HydratedMedia: z.object({
    id: Id,
    position: z.number().int(),
    url: z.string().meta({ example: 'http://localhost:9000/media/posts/cmy.../0.jpg' }),
  }),

  PostHydrated: z.object({
    id: Id,
    userId: Id,
    content: z.string(),
    createdAt: IsoDate,
    updatedAt: IsoDate,
    user: z.object({
      id: Id,
      firstName: z.string(),
      lastName: z.string(),
      profilePhoto: PhotoUrl,
    }),
    media: z.array(
      z.object({
        id: Id,
        position: z.number().int(),
        url: z.string(),
      }),
    ),
    _count: z.object({ comments: z.number().int(), reactions: z.number().int() }),
  }),

  CommentBase: z.object({
    id: Id,
    postId: Id,
    userId: Id,
    content: z.string(),
    createdAt: IsoDate,
    updatedAt: IsoDate,
  }),

  CommentHydrated: z.object({
    id: Id,
    postId: Id,
    userId: Id,
    content: z.string(),
    createdAt: IsoDate,
    updatedAt: IsoDate,
    user: z.object({
      id: Id,
      firstName: z.string(),
      lastName: z.string(),
      profilePhoto: PhotoUrl,
    }),
  }),

  ReactionResult: z.object({
    reaction: z.enum(['LIKE', 'DISLIKE']).nullable(),
    likeCount: z.number().int(),
    dislikeCount: z.number().int(),
  }),

  FriendshipBase: z.object({
    id: Id,
    senderId: Id,
    receiverId: Id,
    status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED']),
    createdAt: IsoDate,
    updatedAt: IsoDate,
  }),

  IncomingFriendRequest: z.object({
    id: Id,
    senderId: Id,
    receiverId: Id,
    status: z.literal('PENDING'),
    createdAt: IsoDate,
    updatedAt: IsoDate,
    sender: z.object({
      id: Id,
      firstName: z.string(),
      lastName: z.string(),
      profilePhoto: PhotoUrl,
    }),
  }),

  FriendItem: z.object({
    id: Id,
    status: z.literal('ACCEPTED'),
    createdAt: IsoDate,
    updatedAt: IsoDate,
    otherUser: z.object({
      id: Id,
      firstName: z.string(),
      lastName: z.string(),
      profilePhoto: PhotoUrl,
    }),
  }),

  NotificationBase: z.object({
    id: Id,
    userId: Id,
    type: z.enum([
      'FRIEND_REQUEST',
      'FRIEND_ACCEPTED',
      'NEW_MESSAGE',
      'POST_LIKE',
      'POST_DISLIKE',
      'POST_COMMENT',
      'COMMENT_LIKE',
      'COMMENT_DISLIKE',
    ]),
    isRead: z.boolean(),
    createdAt: IsoDate,
    postId: Id.nullable(),
    commentId: Id.nullable(),
    messageId: Id.nullable(),
    friendshipId: Id.nullable(),
  }),

  MessageBase: z.object({
    id: Id,
    conversationId: Id,
    senderId: Id,
    content: z.string(),
    createdAt: IsoDate,
  }),

  ConversationCreated: z.object({
    id: Id,
    createdAt: IsoDate,
    lastMessageAt: IsoDate.nullable(),
    otherUser: z.object({
      id: Id,
      firstName: z.string(),
      lastName: z.string(),
      profilePhoto: PhotoUrl,
    }),
  }),

  ConversationSummary: z.object({
    id: Id,
    createdAt: IsoDate,
    lastMessageAt: IsoDate.nullable(),
    otherUser: z
      .object({
        id: Id,
        firstName: z.string(),
        lastName: z.string(),
        profilePhoto: PhotoUrl,
      })
      .nullable(),
    lastMessage: z
      .object({
        id: Id,
        conversationId: Id,
        senderId: Id,
        content: z.string(),
        createdAt: IsoDate,
      })
      .nullable(),
    unreadCount: z.number().int(),
  }),

  PagedMessages: z.object({
    items: z.array(
      z.object({
        id: Id,
        conversationId: Id,
        senderId: Id,
        content: z.string(),
        createdAt: IsoDate,
      }),
    ),
    hasMore: z.boolean(),
  }),

  Deleted: z.object({ deleted: z.literal(true) }),
  Message: z.object({ message: z.string() }),
  Count: z.object({ count: z.number().int() }),
  LastReadAt: z.object({ lastReadAt: IsoDate.nullable() }),
};

/** Documents a JSON request body from its Zod DTO schema. */
export function ApiJsonBody(schema: z.ZodType, description?: string) {
  return ApiBody({ schema: toOpenApiSchema(schema), description });
}

/** Documents a JSON response status + shape from a Zod schema. */
export function ApiJsonResponse(
  status: number,
  schema: z.ZodType,
  description: string,
  isArray = false,
) {
  const openApi = toOpenApiSchema(schema);
  return ApiResponse({
    status,
    description,
    schema: isArray ? { type: 'array', items: openApi } : openApi,
  });
}

/** Documents a multipart/form-data image upload body. */
export function ApiUploadBody(
  field: string,
  options: { isArray?: boolean; maxItems?: number; description?: string } = {},
) {
  const item = { type: 'string', format: 'binary' };
  return applyDecorators(
    ApiConsumes('multipart/form-data'),
    ApiBody({
      description: options.description ?? `Image upload in field "${field}" (image/*, max 5 MB each)`,
      required: true,
      schema: {
        type: 'object',
        required: [field],
        properties: {
          [field]: options.isArray
            ? { type: 'array', items: item, maxItems: options.maxItems }
            : item,
        },
      },
    }),
  );
}

/** Standard error response schema (Nest exceptions + PrismaExceptionFilter + Zod pipe). */
export const ErrorResponseSchema: SchemaObject = {
  type: 'object',
  required: ['statusCode', 'message'],
  properties: {
    statusCode: { type: 'integer', example: 400 },
    message: {
      oneOf: [
        { type: 'string', example: 'Validation failed' },
        { type: 'array', items: { type: 'string' }, example: ['Bad Request'] },
      ],
    },
    error: { type: 'string', example: 'Bad Request' },
    errors: {
      type: 'array',
      description: 'Present only when Zod validation fails (HTTP 400).',
      items: {
        type: 'object',
        required: ['field', 'message'],
        properties: {
          field: { type: 'string', example: 'content' },
          message: { type: 'string', example: 'Too small: expected string to have >=1 characters' },
        },
      },
    },
  },
};

const ErrorDescriptions: Record<number, string> = {
  400: 'Validation failed / bad request',
  401: 'Missing or expired sid session cookie',
  403: 'Forbidden — not the owner / participant / friend',
  404: 'Resource not found',
  409: 'Conflict (duplicate or invalid state)',
  413: 'Uploaded file too large (max 5 MB)',
  503: 'Database unavailable',
};

/** Composed decorator adding the standard error responses to an endpoint. */
export function ApiCommonErrors(statuses: number[] = [400, 401, 403, 404, 409]) {
  return applyDecorators(
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: ErrorDescriptions[status] ?? 'Error',
        schema: ErrorResponseSchema,
      }),
    ),
  );
}
