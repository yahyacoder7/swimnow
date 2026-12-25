# SwimNow API
 
REST API for a social network: users, friendships, posts, comments, reactions, private messaging, notifications and image uploads.
 
## Contents
 
- [SwimNow API](#swimnow-api)
  - [Contents](#contents)
  - [Tech Stack](#tech-stack)
  - [Getting Started](#getting-started)
    - [Prerequisites](#prerequisites)
    - [Installation](#installation)
    - [Production (don't have Nestjs ?)](#production-dont-have-nestjs-)
  - [API Documentation](#api-documentation)
  - [Authentication](#authentication)
  - [Image Uploads](#image-uploads)
  - [Scripts](#scripts)
  - [Project Structure](#project-structure)
  - [Known Limitations](#known-limitations)
 
## Tech Stack
 
| Layer | Technology |
| --- | --- |
| Runtime | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/nodejs/nodejs-original.svg" width="20" height="20" alt=""> Node.js 24 LTS |
| Framework | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/nestjs/nestjs-original.svg" width="20" height="20" alt=""> NestJS 12 |
| Language | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/typescript/typescript-original.svg" width="20" height="20" alt=""> TypeScript 6 |
| Database | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/postgresql/postgresql-original.svg" width="20" height="20" alt=""> PostgreSQL 18 |
| ORM | <img src="https://cdn.simpleicons.org/prisma/5A67D8" width="20" height="20" alt=""> Prisma 7 |
| Object storage | <img src="https://cdn.simpleicons.org/minio/C72E49" width="20" height="20" alt=""> MinIO |
| Validation | <img src="https://cdn.simpleicons.org/zod/408AFF" width="20" height="20" alt=""> Zod 4 |
| Documentation | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/swagger/swagger-original.svg" width="20" height="20" alt=""> Swagger (OpenAPI 3.0) |
| Containers | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/docker/docker-original.svg" width="20" height="20" alt=""> Docker Compose |
| Package manager | <img src="https://cdn.jsdelivr.net/npm/devicon@2.18.0/icons/pnpm/pnpm-original.svg" width="20" height="20" alt=""> pnpm |
| Authentication | Cookie-based sessions |
 
## Getting Started
 
### Prerequisites
 
- Node.js 24 LTS (24.9 or later). The application also runs on 22.12+, but Jest cannot load NestJS 12 packages there.
- pnpm or npm
- Docker with Docker Compose
 
### Installation
 
1. Install dependencies:

   ```bash
   pnpm install
   # or
   npm install
   ```
 
2. Create the environment file:
 
   ```bash
   cp .env.example .env
   ```
 
   Set the database password, the MinIO credentials and `CORS_ORIGIN` (the URL of your frontend). Never commit `.env`.
 
3. Start PostgreSQL and MinIO:
 
   ```bash
   docker compose up -d
   ```
 
4. Generate the Prisma Client and apply migrations:

   ```bash
   pnpm exec prisma generate
   pnpm exec prisma migrate deploy
   # or
   npx prisma generate
   npx prisma migrate deploy
   ```
5. Start the development server:

   ```bash
   pnpm start:dev
   # or
   npm run start:dev
   ```
 
The API is served at `http://localhost:3000/api/v1`.
 
### Production (don't have Nestjs ?)

```bash
pnpm build
pnpm start:prod
# or
npm run build
npm run start:prod
```
 
## API Documentation
 
| Resource     | URL                                   |
| ------------ | ------------------------------------- |
| Swagger UI   | `http://localhost:3000/api/docs`      |
| OpenAPI JSON | `http://localhost:3000/api/docs-json` |
 
## Authentication
 
Authentication uses a session stored in an `httpOnly` cookie named `sid`, valid for 7 days. All endpoints require it except registration and login.
 
| Step     | Request               | Result                                   |
| -------- | --------------------- | ---------------------------------------- |
| Register | `POST /auth/register` | Creates an account. No cookie is set.    |
| Log in   | `POST /auth/login`    | Sets the `sid` cookie.                   |
 
Paths are relative to `/api/v1`.
 
Browser clients must send credentials with every request, including login:
 
- `fetch`: `credentials: 'include'`
- Axios: `withCredentials: true`
 
To try protected endpoints in Swagger UI, log in through `POST /auth/login` first. The browser then sends the cookie automatically. if not put it by hand from browser cookie. 
 
## Image Uploads
 
| Constraint     | Value                 |
| -------------- | --------------------- |
| Request format | `multipart/form-data` |
| Accepted types | `image/*`             |
| Maximum size   | 5 MB                  |
 
## Scripts
 
Run with `pnpm <script>` or `npm run <script>`.
 
| Script       | Description                      |
| ------------ | -------------------------------- |
| `start:dev`  | Start in watch mode              |
| `build`      | Compile TypeScript to `dist/`    |
| `start:prod` | Run the compiled application     |
| `lint`       | Lint the code with oxlint        |
| `test`       | Run the Jest test suite          |
 
## Project Structure
 
```text
.
├── src/                  # Application source code
├── prisma/               # Database schema and migrations
├── docs/                 # Project documentation
├── .env.example          # Environment template
└── docker-compose.yml    # PostgreSQL and MinIO services
```
 
Further reading: [Project Map](docs/PROJECT_MAP.md) and [API Handoff](docs/API_HANDOFF.md).
 
## Known Limitations
 
- **Sessions are held in memory.** A server restart logs out all users, and sessions are not shared between multiple instances.
- **No real-time delivery.** There are no WebSockets or Server-Sent Events, so clients must poll for new messages and notifications.
 