# SwimNow — Project Map

> Persistent quick-reference for future sessions. Read this file first to avoid re-scanning the whole codebase.
> Last verified: 2026-12-24 (live WSL Docker DB + MinIO inspected; NestJS app not running at that time).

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
| Global prefix | `/api/v1` (`src/main.ts`); `cookieParser()` and global `PrismaExceptionFilter` only — **no CORS, no Swagger, no global guard** |
| Listen port | `3000` → `http://localhost:3000/api/v1` |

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
- Postgres healthy; all 3 migrations applied (`_prisma_migrations` = 3).
- Row counts: `users` 11, `posts` 8, `post_media` 2, `comments` 1; `post_reactions`, `comment_reactions`, `friendships`, `conversations`, `conversation_participants`, `messages`, `notifications` all **0**.
- MinIO `/minio/health/live` → 200; buckets `media`, `avatars` from `.env`.
- NestJS app was **not running**; smoke tests must start it first.

## 2. File / module map

```
src/
  main.ts                       # setGlobalPrefix('api/v1'), cookieParser(), PrismaExceptionFilter, listen(3000)
  app.module.ts                 # ConfigModule + PrismaModule + Users/Post/Auth/Comment/Storage modules
  app.controller.ts|service.ts  # GET /api/v1/ -> 'Hello World!'
  prisma/                       # @Global() PrismaModule + PrismaService (PrismaPg adapter, $connect in onModuleInit)
  common/
    filters/prisma-exception.filter.ts
    guards/session/session.guard.ts          # reads req.cookies['sid'], sets req.user = { id }
    pipes/zod-validation.pipe-.ts           # NOTE trailing dash in filename
    uploads/upload-image.options.ts         # imageUploadOptions: 5MB, image/* only, memory storage
  auth/                         # auth.module.ts, auth.controller.ts, auth.service.ts, session.service.ts, dto/
  users/                        # users.module.ts, users.controller.ts, users.service.ts, dto/
  post/                         # post.module.ts, post.controller.ts, post.service.ts, dto/
  comment/                      # comment.module.ts, comment.controller.ts, comment.service.ts, dto/
  storage/                      # storage.module.ts, storage.service.ts, storage.controller.ts (empty stub)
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

**Comment** (`@Controller()` — root-level paths)
- `POST /post/:postId/comment`, `GET /post/:postId/comment` — currently selects post `{ id: true }` and does **not** emit notifications
- `PATCH /comment/:id`, `DELETE /comment/:id` — ownership checked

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
- **Bug 2 (DB done, service pending):** self-friendship blocked by DB CHECK (service should return clean 400); self-messaging is structurally impossible only if `POST /conversations` enforces 2 distinct participants.
- **Bug 8 (optional):** no notification dedupe (like → unlike → like creates multiple rows).
- `SessionGuard` reads `req.cookies['sid']` without `?.` — fails in Jest test modules without `cookieParser()`.
- No CORS in `main.ts` — a browser frontend on another origin needs `app.enableCors({ credentials: true, origin: ... })`.
- `GET /api/v1/` has prefix, but starter e2e `test/app.e2e-spec.ts` expects `/` → would fail as written.
- `users.service.ts` `getUserPosts` returns raw unhydrated posts; `updateAvatar`/`updateCover` duplicate ~45 lines each.
- Unused files: `src/auth/dto/user-signup.dto.ts`, `create-session.dto.ts` schema, `src/users/entities/user.entity.ts`, `src/storage/storage.controller.ts`.
- `.env.example` missing `MINIO_PUBLIC_URL` (required by `StorageService`).

## 6. Feature status & roadmap (next work)

**Done:** Users, Auth (cookie sessions), Posts (+ multi-image), Comments, Storage/MinIO, DB schema + 3 migrations, Docker environment (Postgres + MinIO healthy).

**Remaining (planned, NOT implemented yet):**
1. `docs/PROJECT_MAP.md` — this file.
2. `src/notifications/` — typed `createNotification(actorId, recipientId, type, targetId)` with strict `NotificationType → FK` map (`FRIEND_REQUEST`/`FRIEND_ACCEPTED` → `friendshipId`, `NEW_MESSAGE` → `messageId`, `POST_LIKE`/`POST_DISLIKE`/`POST_COMMENT` → `postId`, `COMMENT_LIKE`/`COMMENT_DISLIKE` → `commentId`), skip self; routes `GET /notifications?limit=50`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`.
3. `src/reaction/` — `POST/DELETE /post/:postId/reactions`, `POST/DELETE /comment/:commentId/reactions`, body `{ reaction: 'LIKE' | 'DISLIKE' }`; POST = upsert (notify only on new/changed), DELETE = remove; return `likeCount`/`dislikeCount`. Also wire `POST_COMMENT` into `CommentService.createComment` (select `post.userId`).
4. `src/friendship/` — `POST /friendships/requests/:receiverId`, `GET /friendships/requests`, `GET /friendships/requests/sent`, `GET /friendships`, `POST /friendships/:id/accept`, `POST /friendships/:id/reject`, `DELETE /friendships/:id`. **Locked decision:** on reject keep `status=REJECTED` on the existing row; on any later new request between the pair, **reuse that row** (`status=PENDING`, new sender/receiver) so the unique pair index never blocks re-requests.
5. `src/conversation/` — `POST /conversations/:userId` find-or-create (exactly 2 distinct users; **no friendship required**), `GET /conversations` sorted by `lastMessageAt desc` with `otherUser`, `lastMessage`, `unreadCount` (`createdAt > lastReadAt` and `senderId !== me`), `GET /conversations/:id`, `POST /conversations/:id/messages` (message + `lastMessageAt` + `NEW_MESSAGE` in one `$transaction`), `GET /conversations/:id/messages?take=50&cursor=<id>`, `PATCH /conversations/:id/read`. Always verify caller is a `ConversationParticipant` (else 404).
6. Register all new modules in `src/app.module.ts`; import `AuthModule` + provide `SessionGuard` in each; import `NotificationsModule` where notifications are emitted.
7. Validate: `pnpm lint`, `pnpm build`, start app on 3000, curl smoke test (register A+B → login A+B with `-c cookieA.txt`/`-c cookieB.txt` → friend request/reject/accept → post + reaction + comment → notifications → conversation + message + read). All URLs under `/api/v1`.

**Design constraints agreed with user:** REST only (no WebSockets/SSE), keep Prisma schema unchanged, all 5 feature areas in the first implementation pass.
