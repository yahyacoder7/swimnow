# Image uploads — shared config

**Files**

| File | Job |
|---|---|
| `src/common/uploads/upload-image.options.ts` | the rules — written **once**, passed to every upload route |

**Goal:** define size limit + type check in one place, then reuse on every upload route.
No copy-pasting `FileInterceptor(...)` config.

---

## 1. How a route uses it

```ts
@Patch('me/avatar')
@UseInterceptors(FileInterceptor('avatar', imageUploadOptions))
async updateAvatar(@UploadedFile() file: Express.Multer.File) { ... }
```

`FileInterceptor('avatar', imageUploadOptions)` means: this route accepts a
`multipart/form-data` field named `avatar`, using the shared rules.

The same for future routes — only the field name changes:

```ts
@UseInterceptors(FileInterceptor('cover', imageUploadOptions))
@UseInterceptors(FileInterceptor('images', imageUploadOptions))
```

The controller imports two things:

```ts
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../common/uploads/upload-image.options';
```

so every route gets the same rules.

---

## 2. The options file

```ts
export const imageUploadOptions: MulterOptions = {
  storage: memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => { ... },
};
```

Three keys, three jobs:

| Key | Answers | Value |
|---|---|---|
| `storage` | where do the bytes live while the request is handled? | engine **object** |
| `limits` | how big may the file be? | `{ fileSize: 5MB }` |
| `fileFilter` | may this file type in? | **function** that answers yes/no |

The object is built **once**, when the module loads. Every request reuses it.

---

## 3. `fn` vs `fn()` — the only real trap

| Write | Meaning | Valid for |
|---|---|---|
| `fileFilter: myFunction` | pass the function, multer calls it later | `fileFilter` |
| `storage: memoryStorage()` | call the factory now, pass the engine it returns | `storage` |

- `memoryStorage` is a **factory function**.
- `memoryStorage()` **runs it once** and returns the engine: `{ _handleFile, _removeFile }`.
- `storage` must be that **object**. If you pass the bare function, multer later does
  `storage._handleFile(...)` → `TypeError: storage._handleFile is not a function` at upload time.

**Why TS may not warn:** Nest types `storage` as `any`, so the wrong value compiles.
The error only appears when a file is actually uploaded.

---

## 4. Why memory storage

The bytes are buffered in RAM, then sent to MinIO/S3 by `StorageService.uploadFile`.
After the request the buffer is gone.

| | memory | disk |
|---|---|---|
| You get | `file.buffer` | `file.path` |
| Extra work | none | read + delete temp file |
| Multiple server instances | fine | file exists on one server only |

Nest uses memory storage **by default**, so the `storage` key can be omitted entirely.
It is kept here for clarity.

> **Prod note:** `import { memoryStorage } from 'multer'` needs the `multer` package at runtime.
> It is available as a transitive dependency (works with `pnpm start:dev`), but
> `pnpm start:prod` would need `pnpm add multer`.

---

## 5. Size limit

`limits.fileSize = 5 * 1024 * 1024` = 5 MB per file.

Bigger file → multer stops reading → Nest returns **413 Payload Too Large** before the handler runs.
Without a limit, someone could upload a huge file into RAM.

---

## 6. Type check

```ts
fileFilter: (_req, file, cb) => {
  if (!file.mimetype.startsWith('image/')) {
    return cb(new BadRequestException('Only image files are allowed'), false);
  }
  cb(null, true);
};
```

| Call | Meaning |
|---|---|
| `cb(null, true)` | accept the file |
| `cb(error, false)` | reject with that error |

`BadRequestException` → client gets **400** with the message.
A plain `Error` would be an unhandled error → **500**.

**Caveat:** `file.mimetype` comes from the client's `Content-Type` header and can be faked.
Real validation would check magic bytes (`file.buffer`). Not implemented yet — mimetype check is
the accepted first step.

---

## 7. What the client sees

| Case | Status | Message |
|---|---|---|
| Not an image (`application/pdf`) | 400 | `Only image files are allowed` |
| File > 5 MB | 413 | Nest's default payload message |
| No file sent | handler runs with `file = undefined` → service throws 400 |
| Valid image | 2xx | URL from `updateAvatar` |

---

## 8. Why the options live in `common/`

`FileInterceptor` is route-level (the field name differs per route), but the **rules** should not
differ. So:

- rules → `common/uploads/upload-image.options.ts`
- routes → one interceptor line each, importing the same options

Change the limit or the allowed types **once**, and every upload route updates.

---

## 9. Note on `Express.Multer.File`

`Express.Multer.File` comes from `@types/multer`, which is **not** auto-loaded because
`tsconfig.json` sets `"types": ["node", "jest"]`. It now includes `"multer"`:

```json
"types": ["node", "jest", "multer"]
```

Without it, `Express.Multer.File` fails with
`Namespace 'global.Express' has no exported member 'Multer'`.
