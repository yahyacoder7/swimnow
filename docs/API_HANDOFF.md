# SwimNow API — Frontend Handoff Guide

This is the quick-start guide for the frontend developer. The full, interactive
reference for every endpoint (request fields, response fields, examples, error
statuses) lives in **Swagger UI**.

## 1. Swagger links

With the backend running on port 3000:

| Resource | URL |
|---|---|
| Swagger UI (interactive, "Try it out") | http://localhost:3000/api/docs |
| OpenAPI 3 JSON (import into Postman / codegen) | http://localhost:3000/api/docs-json |
| API base URL | http://localhost:3000/api/v1 |
| Health check | http://localhost:3000/api/v1/ → `"Hello World!"` |

Swagger is generated from the controllers + Zod DTO schemas, so the documented
fields always match the real validation and responses.

## 2. Running the backend locally

```bash
# 1. Copy environment template and set your Postgres / MinIO passwords
cp .env.example .env

# 2. Start Postgres + MinIO
docker compose up -d

# 3. Install dependencies and generate the Prisma client
pnpm install
pnpm exec prisma generate

# 4. Apply the 3 migrations (only once, on a fresh DB)
pnpm exec prisma migrate deploy

# 5. Start the API
pnpm start:prod     # plain Node: node dist/main (requires pnpm build first)
# or
pnpm start:dev      # watch mode while developing
```

Node.js **v22 LTS or v24** is required (Prisma 7 needs `^20.19 || ^22.12 || >=24`).
NestJS does NOT need to be installed globally — it lives in `node_modules`.

## 3. Authentication (cookie `sid`)

1. `POST /api/v1/auth/register` creates the account but **does not log in**.
2. `POST /api/v1/auth/login` (`{ email, password }`) sets an httpOnly cookie:
   `sid=<uuid>; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` (7 days).
3. Every other endpoint (except register/login and `/`) requires that cookie.
   `SessionGuard` responds `401 { statusCode: 401, message: 'Invalid Session' }` if missing/expired.
4. `POST /api/v1/auth/logout` destroys the session and clears the cookie.

**Browser fetch requirement:** always pass `credentials: 'include'` (axios:
`withCredentials: true`). Sessions are stored in memory — restarting the server
invalidates all cookies, so log in again.

**In Swagger UI:** click `POST /api/v1/auth/login` → Try it out → execute first.
Swagger UI is configured with `withCredentials: true`, so the cookie is then sent
automatically for all subsequent "Try it out" calls in the same browser.
You cannot paste an httpOnly cookie into the Authorize box — log in instead.

**CORS:** by default `main.ts` does not enable CORS, so either run the frontend
through a dev proxy for `/api` → `http://localhost:3000`, or enable CORS on the
backend. With credentials, the origin must be explicit (not `*`).

Example fetch wrapper:

```js
const API = 'http://localhost:3000/api/v1';

export async function api(path, { method = 'GET', body, isFormData = false } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    credentials: 'include',
    headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.message ?? res.statusText), { status: res.status, data });
  return data;
}

// usage
await api('/auth/login', { method: 'POST', body: { email, password } });
const feed = await api('/post');
```

## 4. Response & error conventions

- All timestamps are ISO 8601 strings (`"2026-12-25T17:32:01.215Z"`).
- IDs are CUID strings.
- Success status codes: `200` for GET/PATCH/DELETE and login/logout; `201` for
  POST (including toggle/action endpoints like reactions and friend respond).
- Errors: `{ statusCode, message, error? }`.
  - `400` Zod validation → `{ message: 'Validation failed', errors: [{ field, message }] }`.
  - `401` no/invalid session; `403` not owner/participant/friend; `404` not found;
    `409` duplicate/conflict; `413` image >5 MB; `503` DB unavailable.
- `photo` fields: `register`/`login`/`users/:id/posts` return **raw MinIO object keys**;
  `auth/me`, `users` GET/PATCH/DELETE, feed/posts, comments, friendships lists,
  conversations return **public URLs** (or `null`).

## 5. Feature rules worth knowing

- **Post & comment reactions:** one endpoint each (`POST /post/:id/reactions`,
  `POST /comment/:id/reactions`) with `{ reaction: 'LIKE' | 'DISLIKE' }`.
  Calling with the same reaction removes it (`reaction: null`); calling with a
  different one switches it. Always returns `{ reaction, likeCount, dislikeCount }`.
- **Friendships:** `POST /friendships/requests/:receiverId` → `POST /friendships/:id/respond`
  with `{ action: 'ACCEPT' | 'REJECT' }`. Rejecting keeps the row as `REJECTED`;
  a later request between the same two users reuses that row.
  `GET /friendships/requests` = incoming pending; `GET /friendships` = accepted friends.
- **Notifications:** `GET /notification?limit=50`, `GET /notification/unread-count`,
  `PATCH /notification/:id/read`, `PATCH /notification/read-all`, `DELETE /notification/:id`.
  Rows have **no actor field** — derive the message from `type` and the single non-null
  target FK:
  | `type` | Target FK |
  |---|---|
  | `FRIEND_REQUEST`, `FRIEND_ACCEPTED` | `friendshipId` |
  | `NEW_MESSAGE` | `messageId` |
  | `POST_LIKE`, `POST_DISLIKE`, `POST_COMMENT` | `postId` |
  | `COMMENT_LIKE`, `COMMENT_DISLIKE` | `commentId` |
  REST polling only (no WebSockets/SSE).
- **Conversations / messages (friends-only):**
  `POST /conversations/:userId` find-or-create an `ACCEPTED` friendship chat (`403` otherwise),
  `GET /conversations` (sorted by `lastMessageAt desc`, includes `unreadCount`),
  `POST /conversations/:id/messages` `{ content }`,
  `GET /conversations/:id/messages?take=50&cursor=<oldestMessageId>` →
  `{ items, hasMore }`, `PATCH /conversations/:id/read`.
  Non-participants always get `404` (chat existence is hidden).
- **Image uploads:** `multipart/form-data`, `image/*` only, max 5 MB per file.
  Fields: `avatar` (`PATCH /users/me/avatar`), `cover` (`PATCH /users/me/cover`),
  `images` (`POST /post/:id/images`, 1–10 files). Upload endpoints return a
  public URL (or array of `{ id, position, url }`), not a raw key.

## 6. Useful checks

```bash
node scripts/check-swagger.mjs   # verifies every operation has summary + responses
```

To generate a typed client from the OpenAPI JSON, e.g.:
`pnpm dlx openapi-typescript http://localhost:3000/api/docs-json -o src/api-types.ts`
