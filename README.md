# SwimNow — Social Network Backend API

REST API for a social network with users, posts, comments, reactions, friendships, private messaging, notifications, and photo uploads (MinIO). Built with **NestJS 12**, **Prisma 7**, **PostgreSQL 18**, and **MinIO**.

**No WebSockets/SSE** — REST polling only.

---

## 📋 Table of Contents

1. [Tech Stack](#tech-stack)
2. [Prerequisites](#prerequisites)
3. [Quick Start (Exact Order)](#quick-start-exact-order)
4. [Environment Variables](#environment-variables)
5. [Authentication (Cookie `sid`)](#authentication-cookie-sid)
6. [API Documentation (Swagger)](#api-documentation-swagger)
7. [API Endpoints Overview](#api-endpoints-overview)
8. [Important Rules](#important-rules)
9. [Frontend Integration Notes](#frontend-integration-notes)
10. [Commands](#commands)

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | NestJS 12 (TypeScript 6) |
| ORM | Prisma 7 (PostgreSQL) |
| Database | PostgreSQL 18 (Docker) |
| Object Storage | MinIO (Docker) — profile photos, covers, post media |
| Validation | Zod 4 |
| Sessions | In-memory `Map` (7-day TTL, lost on server restart) |
| Auth | httpOnly `sid` cookie (`sameSite=lax`, 7 days) |
| Docs | Swagger/OpenAPI 3.0 |

---

## 📦 Prerequisites

- **Node.js** v22 LTS or v24 (Prisma 7 requires `^20.19 \|\| ^22.12 \|\| >=24`)
- **pnpm** (package manager)
- **Docker** + **Docker Compose** (for Postgres + MinIO)
- **pnpm** global: `npm install -g pnpm` (if not already installed)

---

## 🚀 Quick Start (Exact Order)

Follow these steps in order. Do not skip steps.

### Step 1 — Clone the repository

```bash
git clone https://github.com/yahyacoder7/swimnow.git
cd swimnow
```

### Step 2 — Copy environment template

```bash
cp .env.example .env
```

Then edit `.env` if you need to change ports or passwords. The defaults work for local development.

### Step 3 — Start PostgreSQL + MinIO (Docker)

```bash
docker compose up -d
```

Wait for both containers to be healthy:

```bash
docker compose ps
```

You should see `swimnow-postgres` and `swimnow-minio` both running.

### Step 4 — Install dependencies

```bash
pnpm install
```

### Step 5 — Generate Prisma client

```bash
pnpm exec prisma generate
```

### Step 6 — Apply database migrations

```bash
pnpm exec prisma migrate deploy
```

This applies the 3 existing migrations.

### Step 7 — Start the API server

**Production build (recommended for handoff):**

```bash
pnpm build        # compiles to dist/
pnpm start:prod   # runs: node dist/main
```

**Or development mode (watch):**

```bash
pnpm start:dev
```

The API will be running at: **http://localhost:3000/api/v1**

---

## 🔐 Environment Variables

### `.env` (gitignored — create locally)

Copy `.env.example` to `.env` and edit as needed. Required variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `POSTGRES_USER` | Postgres username | `swimnow` |
| `POSTGRES_PASSWORD` | Postgres password | (change it) |
| `POSTGRES_DB` | Database name | `swimnow` |
| `POSTGRES_PORT` | Host port for Postgres | `5432` |
| `DATABASE_URL` | Full Prisma connection string | `postgresql://...` |
| `MINIO_ROOT_USER` | MinIO access key | `swimnow-minio` |
| `MINIO_ROOT_PASSWORD` | MinIO secret key | (change it) |
| `MINIO_API_PORT` | Host port for MinIO S3 API | `9000` |
| `MINIO_CONSOLE_PORT` | Host port for MinIO console | `9001` |
| `MINIO_ENDPOINT` | App's S3 API URL | `http://localhost:9000` |
| `MINIO_BUCKET_MEDIA` | Media bucket name | `media` |
| `MINIO_BUCKET_AVATARS` | Avatars bucket name | `avatars` |
| `MINIO_PUBLIC_URL` | Public URL for MinIO objects | `http://localhost:9000` |
| `CORS_ORIGIN` | Frontend origin for CORS | `http://localhost:5173` |
| `TZ` | Timezone | `UTC` |

---

## 🔑 Authentication (Cookie `sid`)

All endpoints except `POST /auth/register` and `POST /auth/login` require an authenticated session.

### Flow

1. **`POST /auth/register`** — Creates the account. **Does NOT set a cookie.** Returns user data (without password).
2. **`POST /auth/login`** — Validates email/password and sets an httpOnly `sid` cookie (7 days).
3. **Every other request** — Must include the `sid` cookie.

### Frontend requirement

Always send credentials with requests:

```js
// fetch
fetch('http://localhost:3000/api/v1/auth/me', {
  credentials: 'include',  // REQUIRED — sends the sid cookie
})

// axios
axios.get('http://localhost:3000/api/v1/auth/me', {
  withCredentials: true,   // REQUIRED
})
```

**Sessions are in-memory** — restarting the server invalidates all cookies. Users must log in again after a restart.

---

## 📖 API Documentation (Swagger)

Interactive Swagger UI (with "Try it out"):

| Resource | URL |
|----------|-----|
| Swagger UI | http://localhost:3000/api/docs |
| OpenAPI JSON | http://localhost:3000/api/docs-json |
| API Base | http://localhost:3000/api/v1 |
| Health check | http://localhost:3000/api/v1/ → `"Hello World!"` |

**How to test in Swagger UI:**

1. Open `POST /auth/login` → Try it out → Enter email/password → Execute. This sets the `sid` cookie in your browser.
2. The cookie is automatically attached to all subsequent "Try it out" calls in the same tab (`withCredentials: true` is configured).
3. You cannot paste the cookie into the Authorize box (it's httpOnly). Log in through Swagger UI first.

---

## 📡 API Endpoints Overview

All paths are prefixed with `/api/v1`.

### Auth
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/auth/register` | Create account (no cookie set) | ❌ |
| POST | `/auth/login` | Login, sets `sid` cookie | ❌ |
| GET | `/auth/me` | Get current user (photos hydrated to URLs) | ✅ |
| POST | `/auth/logout` | Destroy session, clear cookie | ✅ |

### Users
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/users` | Current user's own profile | ✅ |
| GET | `/users/:id` | Get user by ID (self-only) | ✅ |
| PATCH | `/users/:id` | Update profile (self-only, no Zod validation at runtime) | ✅ |
| DELETE | `/users/:id` | Delete account (self-only) | ✅ |
| GET | `/users/:id/posts` | User's posts (raw, no media/URLs) | ✅ |
| PATCH | `/users/me/avatar` | Upload avatar image (multipart, `avatar` field) | ✅ |
| PATCH | `/users/me/cover` | Upload cover image (multipart, `cover` field) | ✅ |

### Post
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/post` | Create post | ✅ |
| PATCH | `/post/:id` | Update post (owner only) | ✅ |
| GET | `/post` | Feed (hydrated, 20 latest) | ✅ |
| GET | `/post/:id` | Get post by id (hydrated) | ✅ |
| DELETE | `/post/:id` | Delete post (owner only) | ✅ |
| POST | `/post/:id/images` | Upload 1–10 images to post | ✅ |
| DELETE | `/post/:id/images/:imageId` | Delete image from post | ✅ |
| POST | `/post/:id/reactions` | Toggle like/dislike (single endpoint) | ✅ |

### Comment
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/post/:postId/comment` | Create comment | ✅ |
| GET | `/post/:postId/comment` | Get comments for post | ✅ |
| PATCH | `/comment/:id` | Update comment (owner only) | ✅ |
| DELETE | `/comment/:id` | Delete comment (owner only) | ✅ |
| POST | `/comment/:id/reactions` | Toggle like/dislike (single endpoint) | ✅ |

### Friendship
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/friendships/requests/:receiverId` | Send friend request | ✅ |
| GET | `/friendships/requests` | Incoming pending requests | ✅ |
| GET | `/friendships` | Accepted friends list | ✅ |
| POST | `/friendships/:id/respond` | Accept or reject request (`{ action: 'ACCEPT' \| 'REJECT' }`) | ✅ |
| DELETE | `/friendships/:id` | Unfriend or cancel pending | ✅ |

### Conversation / Messages (Friends-Only)
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/conversations/:userId` | Find or create 1-on-1 chat (requires ACCEPTED friendship) | ✅ |
| GET | `/conversations` | List conversations with unread counts | ✅ |
| POST | `/conversations/:id/messages` | Send message | ✅ |
| GET | `/conversations/:id/messages?take=50&cursor=` | Cursor-paginated message history | ✅ |
| PATCH | `/conversations/:id/read` | Mark conversation as read | ✅ |

### Notification
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/notification?limit=50` | User's notifications (newest first) | ✅ |
| GET | `/notification/unread-count` | Unread count | ✅ |
| PATCH | `/notification/:id/read` | Mark one as read | ✅ |
| PATCH | `/notification/read-all` | Mark all as read | ✅ |
| DELETE | `/notification/:id` | Delete notification | ✅ |

---

## ⚠️ Important Rules

- **Friends-only chat:** You cannot start a conversation or send a message to someone you are not friends with. Requires an `ACCEPTED` friendship in either direction. Non-participants get `404` (chat existence is hidden).
- **Reactions are toggle:** One endpoint each for post/comment reactions (`POST .../reactions` with `{ reaction: 'LIKE' \| 'DISLIKE' }`). Same reaction removes it; different reaction switches it. Returns `{ reaction, likeCount, dislikeCount }`.
- **Friend request respond:** Single endpoint `POST /friendships/:id/respond` with `{ action: 'ACCEPT' \| 'REJECT' }`. Only the receiver can respond. Rejecting keeps the row as `REJECTED`; a later request reuses it.
- **Photos:** Register/login return raw MinIO object keys. Auth/me, users, posts, comments, friendships, conversations return hydrated public URLs (or `null`).
- **Notifications have no `actorId`:** Display text is derived from the `type` field plus the single non-null target FK (`postId`, `commentId`, `messageId`, or `friendshipId`).
- **CORS:** Enabled for `http://localhost:5173` with `credentials: true`. Change `CORS_ORIGIN` in `.env` if your frontend runs elsewhere.
- **Image uploads:** `multipart/form-data`, `image/*` only, max 5 MB per file.

---

## 🖥 Frontend Integration Notes

- **Backend does NOT need NestJS installed globally.** It runs on plain Node: `node dist/main` (`pnpm start:prod`).
- **Cookie auth:** Use `credentials: 'include'` on all fetch requests after login.
- **Swagger:** Test all endpoints interactively at `http://localhost:3000/api/docs`.
- **OpenAPI JSON:** Import into Postman or generate types from `http://localhost:3000/api/docs-json`.
- **Session restart:** In-memory sessions are lost on server restart — users must re-login.

---

## 📦 Commands

```bash
# Infrastructure
docker compose up -d          # Start Postgres + MinIO
docker compose down           # Stop containers (keeps data)
docker compose down -v        # Wipe all data (⚠️)

# App
pnpm install                  # Install dependencies
pnpm build                    # Compile TypeScript to dist/
pnpm start:prod               # Run: node dist/main
pnpm start:dev                # Run in watch mode
pnpm exec prisma generate     # Generate Prisma client
pnpm exec prisma migrate deploy # Apply migrations
pnpm lint                     # Run oxlint
pnpm test                     # Run Jest tests
```

---

## 📁 Project Structure

```
src/
  main.ts                     # App entry: CORS, cookieParser, Swagger, Prisma filter
  app.module.ts               # Module registration
  docs/
    swagger.setup.ts          # Swagger UI + OpenAPI config
    api-schemas.ts            # Shared OpenAPI schema helpers
  auth/                       # Register, login, me, logout (cookie sessions)
  users/                      # Profile, avatar, cover upload
  post/                       # Posts, images, reactions
  comment/                    # Comments, reactions
  friendship/                 # Friend requests, respond, friends list
  conversation/               # 1-on-1 chats, messages
  notification/               # Notification list, read, delete
  storage/                    # MinIO service (uploads, URLs)
  common/                     # Guards, pipes, filters, upload options
prisma/
  schema.prisma               # Database schema (do not modify)
  migrations/                 # 3 applied migrations
docs/
  PROJECT_MAP.md              # Detailed route/convention map
  API_HANDOFF.md              # Frontend handoff guide
.env                          # Local environment (gitignored)
.env.example                  # Environment template
docker-compose.yml            # Postgres + MinIO
```

---

## 🤝 Frontend Handoff

- Backend runs on plain Node via `pnpm start:prod` — no NestJS installation needed by the frontend team.
- Full interactive API reference: `http://localhost:3000/api/docs`
- OpenAPI spec: `http://localhost:3000/api/docs-json`
- See `docs/API_HANDOFF.md` for the complete frontend integration guide.
