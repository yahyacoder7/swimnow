# Auth, Cookies & Sessions — SwimNow

> The problem this document solves: **login "works", but the next request forgets who you are.**
>
> Everything below is ordered as: **base → problem → fix**. Read it in that order.

---

## 0. The 5 pieces, at a glance

| Piece | Where it lives | What it is |
|---|---|---|
| `req` | server, per request | the incoming envelope from the browser |
| `res` | server, per request | the outgoing envelope back to the browser |
| cookie | **browser** | a name tag the browser stores and re-sends |
| `sid` | inside the cookie | a random UUID — a label, nothing else |
| session (`Map`) | **server** | the guest list: `sid → { userId, expiresAt }` |

---

# PART 1 — THE BASE

## 1.1 HTTP has no memory

Every HTTP request is a brand-new stranger:

```
Request 1: "I want to log in"     → server: "ok, who are you?"
Request 2: "Give me my posts"     → server: "who are you? I've never met you"
Request 3: "Post this"            → server: "who are you??"
```

The server genuinely does not remember the previous request. That is how HTTP was designed.
Login working is **not** the same as staying logged in.

## 1.2 The cookie is a name tag

To fix the memory problem, the server hands the browser a **name tag**, and the browser shows
it on every future request automatically.

```
Login response:  "Here, keep this tag: sid=9b1d"
Later request:   "Hi, I'm sid=9b1d"      ← browser adds this line by itself
```

A cookie is **not** a session. It is just a label. The real information stays on the server:

```
Server's Map (the guest list):
    sid 9b1d  →  { userId: "cmwm...", expiresAt: 1735... }
```

## 1.3 The two stores

| Where | Holds | Survives restart? |
|---|---|---|
| **Browser** | the name tag `sid=9b1d` | yes (until `maxAge`) |
| **Server** | the guest list `9b1d → userId` | **no** — a JS `Map` dies with the process |

Consequence: restart the server → the browser still sends the old `sid`, but the Map is empty →
`401`. The cookie still exists; it is just meaningless now.
(For real persistence you would use Redis or a DB table — later.)

Security point: the browser never knows *who* the user is. It only knows the label. The UUID is
useless unless the server's Map still contains it.

## 1.4 What `req` and `res` actually are

Every request creates exactly **two** objects — the two envelopes:

```
   Browser                                    Server
      │                                          │
      │  ──── req (incoming envelope) ────────▶  │
      │                                          │  ...work...
      │  ◀─── res (outgoing envelope) ─────────  │
```

| Object | Meaning | Has |
|---|---|---|
| `req` | the letter the browser **sent you** | `req.headers`, `req.body`, `req.params`, `req.cookies` |
| `res` | the **blank reply envelope** you fill in | `res.cookie()`, `res.json()`, `res.status()`, `res.send()` |

`res` is just a JavaScript object. Express creates it. Nest hands it to you so you can write the
reply. Nothing magical.

`res.cookie('sid', '9b1d')` writes one line on the outside of the reply envelope:

```http
Set-Cookie: sid=9b1d; Path=/; HttpOnly
```

The browser reads that line when the reply arrives and saves the name tag.

## 1.5 Two directions — do not mix them

| Action | Direction | Function | Lives in |
|---|---|---|---|
| **write** a cookie | server → browser | `res.cookie(...)` | **controller** |
| browser stores it | — | automatic | browser |
| browser sends it | browser → server | automatic | browser |
| read the raw header | browser → server | `req.headers.cookie` | any middleware |
| **parse** header → object | browser → server | `cookieParser()` | `main.ts` |
| read the parsed cookie | browser → server | `req.cookies.sid` | **guard / controller** |

`cookie-parser` does **not** create cookies. It only **unpacks** the `Cookie:` header:

```
"sid=9b1d; theme=dark"   →   { sid: "9b1d", theme: "dark" }
```

If nobody ever called `res.cookie()`, then `req.cookies` is `{}`. Nothing to read, because nothing
was written.

## 1.6 The full loop, step by step

### Request 1 — login

```
1. Browser sends (raw text bytes):
      POST /api/v1/auth/login HTTP/1.1
      Content-Type: application/json

      {"email":"a@b.com","password":"secret123"}

2. Node parses the bytes     → req = { method, url, headers, body: <stream> }

3. Body parser (Nest)        → req.body = { email, password }

4. Nest matches the route    → AuthController.validate()

5. Guards                    → none on /auth/login (must stay public)

6. Zod pipe                  → validates req.body

7. Controller                → this.authService.validateUser(dto)

8. Service                   → find user by email
                             → bcrypt.compare(password, hash)
                             → createSession(userId) → sid "9b1d"
                             → Map.set("9b1d", { userId, expiresAt })
                             → return { restUser, sessionId: "9b1d" }

9. Controller                → res.cookie('sid', "9b1d", {...})
                             → Express writes: Set-Cookie: sid=9b1d; HttpOnly

10. Controller returns       → body: { id, email, ... }   (NO sid, NO password)

11. Browser receives         → sees Set-Cookie → stores it in the cookie jar
```

### Request 2 — protected endpoint

```
1. Browser sends             → GET /api/v1/posts
                               and adds this header BY ITSELF:
                               Cookie: sid=9b1d

2. Node parses               → req.headers.cookie = "sid=9b1d"

3. cookieParser (middleware) → req.cookies = { sid: "9b1d" }

4. Guard                     → sid = req.cookies.sid        → "9b1d"
                               getUserId("9b1d")            → "cmwm..."
                               req.user = { id: "cmwm..." }
                               return true

5. Zod pipe                  → validates body

6. Controller                → posts.create(dto, req.user.id)

7. Service                   → prisma.post.create({ data: { ...dto, userId } })
```

The browser does step 1 and the storing in step 11 **automatically**. No frontend code needed
(except `credentials: 'include'` when frontend and backend are on different ports).

## 1.7 Who does what

| Transformation | Done by | Your job |
|---|---|---|
| bytes → headers | Node | nothing |
| headers → `req.body` | Express body parser | nothing |
| `Cookie:` header → `req.cookies` | `cookie-parser` | `app.use(cookieParser())` |
| `sid` → `userId` | **your guard + SessionService** | write it |
| body validation | Zod pipe | attach the pipe |
| ownership check | your service | `where: { id, userId }` |
| write the cookie | **your controller** | `res.cookie(...)` |

---

# PART 2 — THE PROBLEM

## 2.1 Layers: controller vs service

Nest splits code into layers:

```
CONTROLLER   ← the counter. Talks to the customer. Has req + res.
    │
    ▼
SERVICE      ← the back office. Does the work. NO req, NO res.
    │
    ▼
PRISMA/MAP   ← storage
```

The service is a **plain class**, created once at startup. It has no idea a request exists. It
could be called by a cron job, a queue worker, or another service — none of those have a `Response`.

`res` is a **per-request** object. Nest only hands it out at the controller boundary (`@Res()`).

So this can never work inside `auth.service.ts`:

```ts
res.cookie('sid', sessionId, { ... });  // ❌ there is no `res` in this file
```

It is not a TypeScript problem — the object simply is not there. The back-office worker cannot
stamp the customer's reply envelope. Only the counter clerk can.

## 2.2 The three symptoms

| # | Symptom | Real cause |
|---|---|---|
| 1 | Login succeeds, but you are never logged in | `res.cookie()` never ran in a place that has a `res` |
| 2 | Guard always says 401 / always allows | it reads `req.cookies['access_token']`, not `sid` |
| 3 | `TS2339: Property 'cookie' does not exist on type 'Response'` | wrong `Response` imported — see 2.3 |

## 2.3 Why `Response` has no `.cookie`

`@nestjs/common` does export a name called `Response`, but it is **not** the response object type.
It is just another name for the `@Res()` parameter decorator:

```ts
// node_modules/@nestjs/common/decorators/http/route-params.decorator.d.ts
export declare const Response: (options?: ResponseDecoratorOptions) => ParameterDecorator;
export declare const Res:      (options?: ResponseDecoratorOptions) => ParameterDecorator;
```

So `import { Response } from '@nestjs/common'` imports a **function/decorator**, not a type.

With the DOM lib loaded (default when `lib` is not set in `tsconfig.json`), TypeScript falls back
to the browser's global `Response` — which is the **fetch API** response. That object has `ok`,
`json()`, `headers`, but **no `.cookie`** → `TS2339`.

The object you actually receive from `@Res()` is Express's `Response`. That type lives in
`@types/express` (already installed).

---

# PART 3 — THE FIX

## Step 1 — service: remove the HTTP line

`src/auth/auth.service.ts`

Delete any `res.cookie(...)` line. The service's job ends at returning data:

```ts
const { password, ...restUser } = user;

return { restUser, sessionId };
```

## Step 2 — controller: set the cookie

`src/auth/auth.controller.ts`

```ts
import { Body, Controller, Post, Res } from '@nestjs/common';
import type { Response } from 'express';   // ✅ the REAL response type
```

```ts
@Post('login')
async validate(
  @Res({ passthrough: true }) res: Response,
  @Body(new ZodValidationPipe(UserLoginDtoSchema)) dto: UserLoginDto,
) {
  const result = await this.authService.validateUser(dto); // { restUser, sessionId }

  res.cookie('sid', result.sessionId, {
    httpOnly: true,
    secure: false,       // true ONLY in production (https)
    sameSite: 'lax',
    path: '/',
    maxAge: 604800000,   // 7 days, milliseconds — same as expiresAt
  });

  return result.restUser; // body = user only; @Res passthrough still sends it
}
```

Rules:

- `@Res({ passthrough: true })` → you can still `return` a value and Nest sends it as JSON.
- Never `return res;` — `res` is the envelope itself, not the payload.
- The variable name `res` is your choice; `reply` is less confusing.

## Step 3 — guard: read the right name, use the result

`src/common/guards/session/session.guard.ts`

```ts
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SessionService } from '../../../auth/session.service';

type AuthedRequest = Request & { user?: { id: string } };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>(); // lowercase boolean!

    const sid = req.cookies?.sid;
    const userId = sid ? this.sessions.getUserId(sid) : null;

    if (!userId) throw new UnauthorizedException('No valid session');

    req.user = { id: userId };
    return true;
  }
}
```

Notes:

- Guard runs **before** pipes — it only reads the cookie, never the body.
- `throw UnauthorizedException` (401) is better than `return false` (generic 403).
- `req.cookies` is plural. There is no `req.cookie.sid`.
- `SessionService.getUserId()` returns `null`; the guard decides the HTTP status.

## Step 4 — module wiring (required, or Nest cannot resolve dependencies)

`src/auth/auth.module.ts`

```ts
providers: [AuthService, SessionService],
exports: [SessionService],   // ✅ make it visible to other modules
```

`src/post/post.module.ts`

```ts
imports: [AuthModule],                 // ✅ bring SessionService in
providers: [PostService, SessionGuard],
```

`src/post/post.controller.ts`

```ts
@UseGuards(SessionGuard)
@Controller('posts')
export class PostController { ... }
```

Do **not** make the guard global — `/auth/login` and `/auth/register` must stay public.

## Step 5 — test

```bash
# login and save the cookie
curl -i -c cookies.txt -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"secret123"}'
```

You must see this header in the response:

```
Set-Cookie: sid=...; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax
```

If it is missing → `res.cookie()` never ran (or the route threw before it).

```bash
# use the saved cookie
curl -i -b cookies.txt http://localhost:3000/api/v1/posts

# without a cookie → must be 401
curl -i http://localhost:3000/api/v1/posts
```

In the browser: DevTools → Application → Cookies → `http://localhost:3000` → look for `sid`.

---

# PART 4 — Cookie options explained

These options are **instructions to the browser**, not to your server. Your server writes them into
the `Set-Cookie` header; the browser then decides how to store the cookie and when to send it back.

```http
Set-Cookie: sid=9b1d...; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Lax
            └─ name/value ┘ └──────────── attributes ────────────┘
```

There are only **three questions** the attributes answer:

| Group | Question | Options |
|---|---|---|
| **Lifetime** | When does the browser delete it? | `maxAge`, `expires` |
| **Visibility** | Can JavaScript read it? | `httpOnly` |
| **Sending rules** | Which requests may carry it? | `secure`, `sameSite`, `path`, `domain` |

Know those three groups and you know everything important.

## 4.1 `httpOnly` — can JS see it?

```
httpOnly: true   → document.cookie does NOT show it. Only HTTP requests carry it.
httpOnly: false  → JavaScript can read it.
```

**What it protects:** XSS. If an attacker injects `<script>` into your page, with `httpOnly: false`
they can do `document.cookie` and steal the session. With `httpOnly: true` they cannot read it.

**Important:** `httpOnly` has nothing to do with HTTPS. It is only about JavaScript.

For a session cookie: **always `true`**.

## 4.2 `secure` — HTTPS only?

```
secure: true   → browser only sends it over https://
secure: false  → sent over http:// too
```

**What it protects:** someone sniffing the network (public Wi-Fi, proxy) reading the cookie in
plain text.

| Environment | Value |
|---|---|
| dev (`http://localhost`) | `false` |
| production (`https://...`) | `true` |

Nuance: modern Chrome/Firefox treat `localhost` as trustworthy and **do** allow `secure: true`
there. But it **will** break over plain `http` on a LAN IP (`192.168.x.x`), and behavior differs
across tools. So: `false` in dev, `true` in prod.

## 4.3 `sameSite` — which requests may carry it?

This is about **cross-site requests** (a form or script on `evil.com` causing a request to
`yourapp.com`).

| Value | Cookie is sent when… |
|---|---|
| `'strict'` | only when the request originates from your own site. Most secure, but clicking a link from Gmail to your site arrives "logged out" on the first hit |
| `'lax'` | normal navigation (clicking a link, typing the URL) **and** your own site's requests. **Not** sent on cross-site POST/form/iframe/image. ✅ best default |
| `'none'` | always, including cross-site. **Requires `secure: true`** |

Use **`'lax'`**. It blocks the classic CSRF attack (an external form POSTing to your API with the
victim's cookie) while not breaking normal browsing.

**About ports:** `localhost:5173` (frontend) → `localhost:3000` (backend) is **same-site**. "Site"
is scheme + domain; **port does not count**. So `sameSite: 'lax'` still works with a dev frontend.
You will need `credentials: 'include'` in `fetch` and `credentials: true` in Nest CORS — that is
CORS, a separate topic from SameSite.

## 4.4 `path` — which URLs get it?

```
path: '/'      → sent to every route on the domain  ✅
path: '/auth'  → only /auth/* routes
```

Good news: **Express already defaults `path` to `'/'`**, so omitting it is usually fine. Being
explicit is still nice because other libraries and tools do not all default the same way.

## 4.5 `maxAge` — how long the browser keeps it

```
maxAge: 604800000   → 7 days, in MILLISECONDS
```

- The browser counts from *now* and deletes the cookie when it expires.
- `expires` is the same idea but as an absolute `Date`.
- **Neither set** → session cookie: deleted when the browser closes.

Keep it equal to your server-side `expiresAt`:

```
session.service.ts   expiresAt: Date.now() + 604800000   ← server deadline
controller           maxAge: 604800000                    ← browser deadline
controller           'sid'  ===  guard's req.cookies.sid
```

If the browser keeps it longer than the server, the user sends a dead sid → 401. If shorter, the
user has to log in again early.

## 4.6 `domain` — which hosts?

**Omit it in dev.** Omitted = host-only: exactly `localhost`. Setting `domain: '.example.com'`
would share it with all subdomains. That is for later, not now.

## 4.7 Reference config

```ts
res.cookie('sid', sid, {
  httpOnly: true,        // JS / XSS cannot read it
  secure: false,         // dev only — true in production
  sameSite: 'lax',       // blocks cross-site POST forms
  path: '/',             // sent to all routes
  maxAge: 604800000,     // 7 days, matches server expiresAt
});
```

Production version — only one line changes:

```ts
secure: true,   // and run behind HTTPS
```

## 4.8 Common mistakes

| Mistake | Result |
|---|---|
| `secure: true` while testing over `http` on a LAN IP | cookie never stored → always 401 |
| `httpOnly: false` on a session cookie | one XSS = stolen session |
| `sameSite: 'none'` without `secure: true` | browser rejects the cookie |
| `maxAge: 604800` (forgot it is milliseconds) | cookie dies in ~10 minutes |
| name `'sid'` here but `req.cookies.sid` elsewhere | guard can never find it |
| `domain: 'localhost'` | often rejected; just omit it |

## 4.9 The one thing to keep in mind

These attributes are **browser-side only**. `httpOnly` does **not** make the session secure on
your server — the browser could still send a stolen cookie. Your real protection is that the `sid`
must exist in the server's `Map` and not be expired. The attributes only reduce how easily it can
be stolen or misused.

**Short version:** `httpOnly` = hide from JS, `secure` = HTTPS only, `sameSite: 'lax'` = block
cross-site POSTs, `maxAge` = lifetime (ms), `path: '/'` = send everywhere, `domain` = forget it for
now.

## 4.10 `res.cookie()` vs `return` — is that two returns?

No. One HTTP response has three parts, and you are writing to two of them:

```http
HTTP/1.1 200 OK                    ← status line
Content-Type: application/json     ← headers
Set-Cookie: sid=9b1d...            ← headers  ← written by res.cookie()
                                   ← blank line
{"id":"...","email":"..."}         ← body     ← written by return
```

| Code | Which part it writes |
|---|---|
| `res.cookie('sid', sid, {...})` | **headers** (`Set-Cookie`) |
| `return result.restUser` | **body** (JSON) |
| status `200` / `201` | set automatically by Nest |

Both go into the **same** response. Not two responses.

`@Res({ passthrough: true })` is what allows both:

```ts
@Res({ passthrough: true }) res: Response
res.cookie(...);      // I touch the headers
return user;          // Nest still sends the body
```

Without `passthrough`, Nest gives you full control and **ignores your return value** — then you
must send the body yourself:

```ts
@Res() res: Response
res.cookie(...);
return res.json(user);   // YOU send the body
```

Never mix the two styles: calling `res.json()` **and** returning a value with passthrough causes a
`Headers already sent` error.

Mental model:

```
res.cookie(...)  = writing on the outside of the envelope  (address, stamps)
return x         = putting the letter inside
```

One envelope, one letter, many stamps.

---

# PART 5 — Error decoder

| Code | Message | Meaning | Where to look |
|---|---|---|---|
| `TS1005` | `',' expected` | parser stopped — a bracket/paren/comma is misplaced | usually **before** the reported column; match brackets |
| `TS2339` | `Property 'X' does not exist on type 'Y'` | wrong type imported | e.g. `Response` from `@nestjs/common` instead of `express` |
| `TS2416` | member not assignable to base | override signature wrong | e.g. `Boolean` instead of `boolean` |
| `TS2304` | `Cannot find name` | missing import | add the import |
| `TS2307` | `Cannot find module` | bad path or missing package | check the file name and extension |

For `TS1005`, the reliable trick: **delete the previous line and retype it**. The mistake is almost
always an unclosed `(` / `{` / `[` there.

Example of the constructor-parameter class of error:

```ts
const res = ...;  // ❌ "Cannot redeclare block-scoped variable" if a param is named res
```

Rename the value: `const result = ...`.

---

# PART 6 — Current file state (snapshot)

Last reviewed: during the auth/login implementation.

| File | Issue |
|---|---|
| `auth.controller.ts:1` | imports `Response` from `@nestjs/common` → TS2339; must be `import type { Response } from 'express'` |
| `auth.controller.ts:6` | `import cookieParser` — unused here; it belongs in `main.ts` |
| `auth.controller.ts:17` | `return res;` → should return `result.restUser` |
| `auth.controller.ts:16` | `secure: true` will break over plain http on a LAN IP; also missing `sameSite` and `maxAge` (`path` defaults to `/`, but be explicit) |
| `auth.service.ts` | `createUser()` is empty — returns `undefined` |
| `auth.service.ts` | unused imports: `CreateUserDtoSchema`, `CreateUserDto` (only used by the empty method) |
| `session.service.ts` | injects `PrismaService` but never uses it |
| `session.service.ts` | unused imports: `UserLoginDto`, `CreateSessionDtoSchema`, `UnauthorizedException` |
| `session.service.ts` | private field named `session` → prefer `sessions` |
| `session.guard.ts` | reads `'access_token'`; ignores `getUserId()` result; always returns `true` |
| `auth.module.ts` | missing `exports: [SessionService]` |
| `post.module.ts` | missing `imports: [AuthModule]` and `providers: [SessionGuard]` |
| `users.service.ts` | must hash with `bcrypt.hash(password, 12)` and `select` without password |

---

# PART 7 — Final checklist

- [ ] service has **no** `res.cookie`
- [ ] controller imports `Response` from **`express`** (type-only import)
- [ ] controller calls `res.cookie('sid', sessionId, {...})`
- [ ] controller returns the user, **not** `res`
- [ ] cookie options: `httpOnly`, `path: '/'`, `sameSite: 'lax'`, `secure: false` in dev, `maxAge` = server expiry
- [ ] guard reads `req.cookies?.sid` and uses the result of `getUserId`
- [ ] guard throws `UnauthorizedException`
- [ ] `AuthModule` exports `SessionService`
- [ ] `PostModule` imports `AuthModule` and provides `SessionGuard`
- [ ] `@UseGuards(SessionGuard)` on the posts controller
- [ ] register hashes the password before storing
- [ ] `curl` shows `Set-Cookie: sid=...`
- [ ] `curl` without the cookie returns `401`

---

## One sentence to remember

> **The browser owns the cookie. The server owns the session. `res.cookie()` is the only bridge
> from server to browser, and it can only be called inside a controller.**
