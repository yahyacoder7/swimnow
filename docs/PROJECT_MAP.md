# SwimNow — Project Map

> Persistent quick-reference for future sessions. Read this file first to avoid re-scanning the whole codebase.
> Last verified: 2026-12-25 (all feature areas implemented, `pnpm lint`/`pnpm build` pass, live smoke tests passed for reactions/notifications/friendships/messaging).

## 1. Stack & runtime

| Item | Value |
|---|---|
| Framework | NestJS 12 (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`), TypeScript 6 |
| ORM | Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`, `pg`), generated client in `src/generated/prisma` (gitignored) |
| DB | PostgreSQL 18 (`postgres:18-alpine`), container `swimnow-postgres`, host port **5433** → 5432, DB `swimnow` |
| Object storage | MinIO-compatible `pgsty/minio:latest`, container `swimnow-minio`, ports **9000** (S3 API) / **9001** (console) |
| Validation | Zod 4 via `new ZodValidationPipe(Schema)` per `@Body()`; no global `ValidationPipe`, no class-validator |
| Auth | Cookie `sid` + in-memory `Map` sessions (lost on server restart), bcrypt 6 |
| Config | `ConfigModule.forRoot({ isGlobal: true })` loading `.env` |
| Global prefix | `/api/v1` (`src/main.ts`); `cookieParser()` + Swagger setup (`src/docs/swagger.setup.ts`) + global `PrismaExceptionFilter` only — **no CORS, no global guard** |
| Listen port | `3000` → `http://localhost:3000/api/v1` |
| Swagger docs | UI at `http://localhost:3000/api/docs`; OpenAPI 3 JSON at `http://localhost:3000/api/docs-json`; `sid` cookie security applied globally (public routes register/login/health explicitly exempt) |

### Commands
```bash
# from project root (Windows shell or WSL /mnt/c/Users/Yahya/Documents/github-projects/swimnow)
pnpm lint          # oxlint --type-aware src/ test/
pnpm build         # nest build
pnpm start:dev     # nest start --watch
pnpm test          # jest (only starter spec exists)
pnpm exec prisma generate   # needed on a fresh clone (src/generated/prisma is gitignored)
```
Docker (WSL Ubuntu user `yahya`): `docker compose up -d`, `docker compose ps`, `docker logs --tail 50 swimnow-postgres`, `docker exec swimnow-postgres psql -U swimnow -d swimnow -c '\dt'`.
Lazydocker for these containers runs inside WSL: `wsl -u yahya -e bash -lc "~/.local/bin/lazydocker"` (Windows lazydocker sees Windows Docker, which is not installed).

### Last verified live state
- Postgres healthy; all 3 migrations applied (`_prisma_migrations` = 3); schema unchanged throughout feature work.
- Smoke-test users were cleaned up; `messages` / `notifications` / `friendships` / reactions all **0** (1 leftover empty conversation row from an earlier test).
- MinIO `/minio/health/live` → 200; buckets `media`, `avatars` from `.env`.
- `pnpm start:prod` (`node dist/main`) running on port 3000 during final smoke tests (in-memory `sid` sessions invalidate on restart).
- Swagger UI at `/api/docs` (OpenAPI JSON at `/api/docs-json`) verified: all 40 operations across 32 paths documented, cookie `sid` security applied, `node scripts/check-swagger.mjs` passes. Live smoke tests passed for auth (register/login/logout/cookie), users, posts (CRUD/feed/reactions toggle), comments (CRUD/reactions), avatar upload, notifications, friendships (send/respond/delete), and conversations (find-or-create/send/cursor-pagination/mark-read/unread counts).

## 2. File / module map

```
src/
  main.ts                       # setGlobalPrefix('api/v1'), cookieParser(), PrismaExceptionFilter, listen(3000)
  app.module.ts                 # ConfigModule + PrismaModule + all 10 feature modules
  app.controller.ts|service.ts  # GET /api/v1/ -> 'Hello World!'
  prisma/                       # @Global() PrismaModule + PrismaService (PrismaPg adapter, $connect in onModuleInit)
  common/
    filters/prisma-exception.filter.ts
    guards/session/session.guard.ts          # reads req.cookies['sid'], sets req.user = { id }
    pipes/zod-validation.pipe-.ts           # NOTE trailing dash in filename
    uploads/upload-image.options.ts         # imageUploadOptions: 5MB, image/* only, memory storage
  auth/                         # auth.module.ts, auth.controller.ts, auth.service.ts, session.service.ts, dto/
  users/                        # users.module.ts, users.controller.ts, users.service.ts, dto/
  post/                         # post.module.ts, post.controller.ts, post.service.ts, dto/ (includes reaction.dto.ts)
  comment/                      # comment.module.ts, comment.controller.ts, comment.service.ts, dto/ (includes reaction.dto.ts)
  storage/                      # storage.module.ts, storage.service.ts, storage.controller.ts (empty stub)
  notification/                 # notification.module.ts, notification.controller.ts, notification.service.ts
  friendship/                   # friendship.module.ts, friendship.controller.ts, friendship.service.ts, dto/respond-friendship.dto.ts
  conversation/                 # conversation.module.ts, conversation.controller.ts, conversation.service.ts, dto/
prisma/
  schema.prisma, prisma7.config.ts, migrations/ (3 applied migrations)
docs/                           # design/bug notes + this PROJECT_MAP.md
.env                            # gitignored; .env.example exists (missing MINIO_PUBLIC_URL)
```

### Existing routes (all under `/api/v1`, all protected by `@UseGuards(SessionGuard)` except register/login)

**Auth** (`@Controller('auth')`, `src/auth/auth.controller.ts`)
- `POST /auth/register` — public; `CreateUserDtoSchema`; creates user (bcrypt 12), returns user without password; **does not set a cookie**
- `POST /auth/login` — public; `UserLoginDtoSchema`; sets `sid` cookie `{ httpOnly: true, secure: false, sameSite: 'lax', path: '/', maxAge: 604800000 }`; returns `restUser`
- `GET /auth/me` — guarded; returns profile with avatar/cover hydrated to public URLs
- `POST /auth/logout` — guarded; destroys session, clears `sid` cookie

**Users** (`@Controller('users')`)
- `GET /users` — current user's own profile (single object, not a list)
- `GET /users/:id`, `PATCH /users/:id`, `DELETE /users/:id` — self-only (`ForbiddenException` otherwise); `PATCH` has **no Zod pipe** (type-only `UpdateUserDto`)
- `GET /users/:id/posts` — self-only, raw posts (no media/URL hydration)
- `PATCH /users/me/avatar` (`avatar` file), `PATCH /users/me/cover` (`cover` file) — upload to `avatars` bucket, return public URL string

**Post** (`@Controller('post')`)
- `POST /post` — `{ content: string.min(1) }`
- `PATCH /post/:id`, `DELETE /post/:id` — ownership checked
- `GET /post` — feed, `orderBy createdAt desc`, `take: 20`, includes `user`, `media`, `_count: { comments, reactions }`, hydrated URLs
- `GET /post/:id` — same includes/hydration
- `POST /post/:id/images` — `FileFieldsInterceptor([{ name: 'images', maxCount: 10 }], imageUploadOptions)` → `media` bucket keys `posts/<postId>/<position>.<ext>`
- `DELETE /post/:id/images/:imageId` — post ownership check + best-effort MinIO delete
- `POST /post/:id/reactions` — body `{ reaction: 'LIKE' | 'DISLIKE' }` (Zod `z.enum(ReactionType)`); single toggle endpoint (none → create, same → delete, different → update); returns `{ reaction, likeCount, dislikeCount }`; emits `POST_LIKE` / `POST_DISLIKE` to post owner (skip self)

**Comment** (`@Controller()` — root-level paths)
- `POST /post/:postId/comment`, `GET /post/:postId/comment` — emits `POST_COMMENT` to post owner on create (skip self)
- `PATCH /comment/:id`, `DELETE /comment/:id` — ownership checked
- `POST /comment/:id/reactions` — same toggle/counts pattern as post reactions; emits `COMMENT_LIKE` / `COMMENT_DISLIKE` to comment owner (skip self)

**Notification** (`@Controller('notification')`, `src/notification/notification.controller.ts`)
- `GET /notification?limit=50` — own notifications, newest first
- `GET /notification/unread-count` — `{ count }`
- `PATCH /notification/:id/read` — mark one read (scoped by `userId` → 404 if not mine)
- `PATCH /notification/read-all` — `{ count }`
- `DELETE /notification/:id` — delete one (scoped by `userId` → 404 if not mine)
- Helper `notificationService.notifyUser(receiverId, type, targetId)` maps `type → FK`; skips self-notifications

**Friendship** (`@Controller('friendships')`, `src/friendship/friendship.controller.ts`)
- `POST /friendships/requests/:receiverId` — send; 400 self, 404 unknown user, 409 pending/already friends; reuses `REJECTED` row (flip to `PENDING`, swap sender/receiver); emits `FRIEND_REQUEST`
- `POST /friendships/:id/respond` — body `{ action: 'ACCEPT' | 'REJECT' }`; single endpoint (same style as reactions); 404 missing, 403 caller ≠ `receiverId`, 409 not `PENDING`; `ACCEPT` emits `FRIEND_ACCEPTED` to original sender, `REJECT` sets `REJECTED` (no notification)
- `GET /friendships/requests` — incoming `PENDING`, with sender public profile (avatar URL hydrated)
- `GET /friendships` — `ACCEPTED` friends, with `otherUser` public profile
- `DELETE /friendships/:id` — unfriend / cancel pending; 404 missing, 403 non-participant; returns `{ deleted: true }`

**Conversation / Message** (`@Controller('conversations')`, `src/conversation/conversation.controller.ts`)
- **Friends-only:** `ACCEPTED` friendship required to start a chat (`403` otherwise); no self-chat (`400`); unknown user `404`; find-or-create returns the same conversation on repeat calls
- `POST /conversations/:userId` — find-or-create 1-on-1 with `otherUser` public profile
- `GET /conversations` — own chats sorted by `lastMessageAt desc` (nulls last), includes `otherUser`, `lastMessage`, `unreadCount` (messages from other user with `createdAt > my lastReadAt`)
- `POST /conversations/:id/messages` — body `{ content: string.trim().min(1) }`; creates message + updates `lastMessageAt` in `$transaction`; emits `NEW_MESSAGE` to the other participant (`messageId` target)
- `GET /conversations/:id/messages?take=50&cursor=<id>` — cursor pagination (`take` 1..100, Zod-validated), returns `{ items, hasMore }` in chronological order
- `PATCH /conversations/:id/read` — sets own `lastReadAt = now`, returns `{ lastReadAt }`
- Every route calls `getMyParticipant(conversationId, me)` → `404` (not 403) for non-participants so chat existence isn't leaked

**App** — `GET /api/v1/` → `'Hello World!'`

## 3. Auth, errors, storage conventions

- **Current user:** no `@CurrentUser` decorator; every guarded controller uses `@Req() req: AuthedRequest` and `req.user!.id` (`AuthedRequest` exported from `src/common/guards/session/session.guard.ts`).
- **Guard wiring:** `SessionGuard` is provided in each feature module (`imports: [AuthModule, StorageModule], providers: [<Service>, SessionGuard]`). `AuthModule` exports `SessionService` but **not** `SessionGuard`. Never make the guard global.
- **Sessions:** in-memory `Map` in `SessionService` (`crypto.randomUUID()`, 7-day TTL, lazy cleanup). Server restart invalidates all cookies → re-login.
- **Errors:** global `PrismaExceptionFilter` maps P-codes (`P2002` → 409, `P2003` → 409, `P2025` → 404, `P2024`/`P1001`/`P1017`/`P2037` → 503, etc.) to `{ statusCode, message }`; services otherwise throw Nest `NotFoundException`, `ForbiddenException`, `BadRequestException`, `UnauthorizedException`. No try/catch around Prisma calls.
- **Validation:** `<Name>DtoSchema = z.object({...}).strict()` + `export type <Name>Dto = z.infer<typeof ...>`; applied via `@Body(new ZodValidationPipe(Schema))` → `400 { message: 'Validation failed', errors: [{ field, message }] }`. Zod 4 (avoid deprecated `z.string().cuid()`).
- **Ownership pattern:** `findUnique({ select: { userId: true } })` → `NotFoundException` → `ForbiddenException('You are not authorized to ...')` before any mutation.
- **Media:** DB stores MinIO **object keys** only; services hydrate URLs at response boundary via `storageService.getPublicUrl(bucket, key)` = `${MINIO_PUBLIC_URL}/${bucket}/${key}`. Buckets `media` and `avatars` are created + made public on `StorageService.onModuleInit()`. Cleanup after deletion is best-effort `.catch(() => undefined)`.

## 4. Database schema & constraints

Enums: `ReactionType {LIKE, DISLIKE}`, `FriendshipStatus {PENDING, ACCEPTED, REJECTED}`, `NotificationType {FRIEND_REQUEST, FRIEND_ACCEPTED, NEW_MESSAGE, POST_LIKE, POST_DISLIKE, POST_COMMENT, COMMENT_LIKE, COMMENT_DISLIKE}`.

| Model / table | Notes |
|---|---|
| `User` / `users` | `id` cuid, `first_name`, `last_name`, `email` unique (case-sensitive), `password` hash, `bio`, `profile_photo`, `cover_photo`, timestamps |
| `Post` / `posts` | `user_id` FK CASCADE, `content` NOT NULL, `created_at`, `updated_at`; index `(user_id, created_at)` |
| `PostMedia` / `post_media` | `post_id` FK CASCADE, `key` (MinIO), `position`; index `(post_id, position)` |
| `PostReaction` / `post_reactions` | `post_id`, `user_id`, `reaction`; `UNIQUE (post_id, user_id)`, CASCADE |
| `Comment` / `comments` | `post_id`, `user_id`, `content`, timestamps; index `(post_id, created_at)` |
| `CommentReaction` / `comment_reactions` | `comment_id`, `user_id`, `reaction`; `UNIQUE (comment_id, user_id)`, CASCADE |
| `Friendship` / `friendships` | `sender_id`, `receiver_id`, `status` default `PENDING`; raw unique index `friendships_unique_pair ON friendships (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id))`; check `friendships_no_self (sender_id <> receiver_id)`; index `(receiver_id, status)` |
| `Conversation` / `conversations` | `created_at`, `last_message_at` nullable |
| `ConversationParticipant` / `conversation_participants` | `conversation_id`, `user_id`, `last_read_at` nullable; `UNIQUE (conversation_id, user_id)`; index `(user_id)` |
| `Message` / `messages` | `conversation_id`, `sender_id`, `content`, `created_at`; index `(conversation_id, created_at)`; **no `receiver_id`, no `is_read`** |
| `Notification` / `notifications` | `user_id` (recipient), `type`, `is_read` default false, `created_at`, typed nullable FKs `post_id`, `comment_id`, `message_id`, `friendship_id` (all CASCADE); index `(user_id, is_read)` |

Key DB facts:
- Expression index `friendships_unique_pair` is **invisible to Prisma `findUnique`** — duplicate checks must use `findFirst({ where: { OR: [ {senderId: me, receiverId: target}, {senderId: target, receiverId: me} ] } })`.
- `Notification` has **no `actorId`** — actor info (if needed) must be hydrated from the target relation.
- Migrations: `20261010122128_init`, `20261010131900_notification_typed_fks`, `20261010152700_posts_media_and_conversations` (all applied).

## 5. Known bugs / gotchas

- **Bug 4 (open):** email uniqueness is case-sensitive (`A@x.com` vs `a@x.com`); no email normalization. Use identical casing in smoke tests.
- **Bug 2 (resolved):** self-friendship returns clean 400 in `FriendshipService`; `POST /conversations/:userId` also rejects self with 400.
- **Bug 8 (optional):** no notification dedupe (like → unlike → like creates multiple rows).
- `SessionGuard` reads `req.cookies['sid']` without `?.` — fails in Jest test modules without `cookieParser()`.
- No CORS in `main.ts` — a browser frontend on another origin needs `app.enableCors({ credentials: true, origin: ... })`.
- `GET /api/v1/` has prefix, but starter e2e `test/app.e2e-spec.ts` expects `/` → would fail as written.
- `users.service.ts` `getUserPosts` returns raw unhydrated posts; `updateAvatar`/`updateCover` duplicate ~45 lines each.
- Unused files: `src/auth/dto/user-signup.dto.ts`, `create-session.dto.ts` schema, `src/users/entities/user.entity.ts`, `src/storage/storage.controller.ts`.
- `.env.example` missing `MINIO_PUBLIC_URL` (required by `StorageService`).

## 6. Feature status & roadmap

**Done (all 5 backend areas):**
- Users, Auth (cookie sessions), Posts (+ multi-image), Comments, Storage/MinIO, DB schema + 3 migrations, Docker environment (Postgres + MinIO healthy).
- `docs/PROJECT_MAP.md` — this file.
- Post & comment reactions (single toggle endpoint each, counts, typed notifications).
- Notifications (5 routes + `notifyUser(receiverId, type, targetId)` helper; all 8 `NotificationType` values have emitters).
- Friendships (send/respond/list incoming/list friends/delete; `REJECTED` row reuse; typed notifications).
- Conversation & messaging (5 routes; friends-only; unread counts; cursor pagination; `NEW_MESSAGE`).
- All modules registered in `src/app.module.ts`; `AuthModule` + `SessionGuard` + `NotificationModule` + `StorageModule` imported where needed.

**Optional future enhancements (not required for basic backend):**
- `GET /friendships/requests/sent` (outgoing pending) and `GET /conversations/:id` (single chat detail).
- Notification dedupe (like → unlike → like currently creates multiple rows; Bug 8).
- CORS in `main.ts`, email normalization (Bug 4), hydration of `users.service.ts` `getUserPosts`.
- REST polling on frontend for notifications/messages (no WebSockets/SSE by design).

**Design constraints agreed with user:** REST only (no WebSockets/SSE), keep Prisma schema unchanged, single-endpoint action pattern with body `{ reaction }` / `{ action }`, friends-only private chat, readable code with JSDoc/comments for complex logic.
