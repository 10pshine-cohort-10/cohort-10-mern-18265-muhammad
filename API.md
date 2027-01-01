# API Documentation

Derived from the backend code in `backend/src` (Express 5 + Mongoose). Base URL is not hard-coded; the server listens on `process.env.PORT || 5000` (`backend/src/server.js`), e.g. `http://localhost:5000` in local development.

## Router prefixes

| Prefix | Router file |
| --- | --- |
| `/api/auth` | `backend/src/modules/auth/auth.routes.js` |
| `/api/users` | `backend/src/modules/users/user.routes.js` |
| `/api/notes` | `backend/src/modules/notes/note.routes.js` |

All routes below are mounted under those prefixes in `backend/src/app.js`.

## Authentication mechanism

- Authentication uses **httpOnly cookies only**. There is **no** `Authorization: Bearer ...` header handling anywhere in the code.
- Two cookies are issued at login (`backend/src/modules/auth/auth.controller.js`):
  - `accessToken`: a JWT signed with `ACCESS_TOKEN_SECRET`, payload `{ sub: userId, sid: sessionId }`, expiry `ACCESS_TOKEN_EXPIRES_IN` (default `15m`).
  - `refreshToken`: an opaque string in the format `<sessionId>.<randomPart>.<signature>`:
    - `sessionId`: 24 hex characters (the `Session` `_id`).
    - `randomPart`: 32 random bytes hex-encoded (64 hex characters).
    - `signature`: HMAC-SHA256 of `<sessionId>.<randomPart>` using `REFRESH_TOKEN_SECRET` (64 hex characters).
    - Stored only as a SHA-256 hash in `Session.refreshTokenHash` (the raw token is never stored). The token has no embedded expiry; validity is enforced by the `Session` document's `expiresAt`/`revokedAt`.
- Cookie options (`backend/src/utils/cookieOptions.js`): `httpOnly: true`, `secure: process.env.NODE_ENV === "production"`, `sameSite: "lax"`, `path: "/"`.
  - `accessToken` `maxAge` is derived from the JWT's `exp - iat` in seconds × 1000 (falls back to 15 minutes).
  - `refreshToken` `maxAge` is the remaining time until the session's `expiresAt`, or `REFRESH_TOKEN_EXPIRES_IN_DAYS` days (default 30) when not supplied (login).
- Clients send the cookies automatically (browser cookies / `Cookie` request header). CORS is configured with `credentials: true` and origin `process.env.CLIENT_URL?.trim() || "http://localhost:5173"`.
- Protected routes use the `protect` middleware (`backend/src/middleware/auth.middleware.js`), which reads `req.cookies.accessToken`, verifies the JWT, then checks that the referenced `Session` exists, belongs to the user, is not revoked (`revokedAt: null`), and has `expiresAt > now`, and that the user still exists.

## Common error response shape

Errors thrown by controllers/services/middleware are formatted by `backend/src/middleware/error.middleware.js`:

```json
{
  "success": false,
  "message": "Error message",
  "errors": ["optional array of strings"],
  "stack": "only included when NODE_ENV=development"
}
```

- `errors` is omitted when empty (JSON serialization drops `undefined`).
- `stack` is omitted unless `NODE_ENV === "development"`.
- Any unexpected error becomes `500` with message `"Internal Server Error"` outside development (the original message is shown in development).
- Global mappings in the error middleware:
  - Malformed JSON body (`entity.parse.failed`): `400`, `"Invalid JSON payload."`
  - `JsonWebTokenError`: `401`, `"Invalid token."`
  - `TokenExpiredError`: `401`, `"Token has expired."`
  - MongoDB duplicate key (`code === 11000`): `409`, `"<Field> already exists."` (first key of `keyPattern`, capitalized) or `"Resource already exists."`
  - `CastError`: `400`, `"Invalid resource id."`
  - Mongoose `ValidationError`: `400`, `"Validation failed."`, with `errors` array of field messages.

## Unmatched routes

Any request to an undefined method/path (after the routers) returns:

- Status: `404`
- Body:

```json
{
  "success": false,
  "message": "Route not found."
}
```

(No `errors` or `stack` fields; this handler responds directly.)

---

## 1. Register

- **Method and path:** `POST /api/auth/register`
- **What it does:** Validates the body, checks whether the email already exists, hashes the password with bcrypt (cost 12), creates a `User`, and returns the public user fields. Does **not** create a session or set cookies.
- **Authentication:** Not required. No cookies or headers are read. Rate-limited by `authRateLimiter` mounted at `/api/auth/register`.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** `application/json`, all fields required.

| Field | Type | Required | Rules (from `registerSchema`, `backend/src/modules/auth/auth.validation.js`) |
| --- | --- | --- | --- |
| `name` | string | yes | trimmed; min 2, max 50 chars |
| `email` | string | yes | trimmed; max 254; valid email format; lowercased |
| `password` | string | yes | min 8, max 128 chars; UTF-8 byte length ≤ 72; at least one lowercase letter, one uppercase letter, one digit, one non-alphanumeric character |

- **Success response:** `201 Created`

```json
{
  "success": true,
  "message": "Registration successful.",
  "data": {
    "id": "ObjectId string",
    "name": "string",
    "email": "string"
  }
}
```

- **Error responses:**
  - `400` validation failure: `message` is the **first** Zod issue's message. Schema-defined messages:
    - `"Name must be at least 2 characters"`
    - `"Name cannot exceed 50 characters"`
    - `"Email is too long"`
    - `"Please provide a valid email"`
    - `"Password must be at least 8 characters"`
    - `"Password cannot exceed 128 characters"`
    - `"Password cannot exceed 72 bytes"`
    - `"Password must contain at least one lowercase letter"`
    - `"Password must contain at least one uppercase letter"`
    - `"Password must contain at least one number"`
    - `"Password must contain at least one special character"`
    - For missing fields or wrong types, the exact message is Zod-generated and not hard-coded in the repo: **UNCLEAR** (depends on Zod default issue text).
  - `400` malformed JSON: `"Invalid JSON payload."`
  - `400` Mongoose validation failure: `"Validation failed."` with `errors` array (Mongoose schema messages: `"Name is required"`, `"Name must be at least 2 characters"`, `"Name cannot exceed 50 characters"`, `"Email is required"`, `"Email cannot exceed 254 characters"`, `"Password is required"`).
  - `409` email already exists (pre-check in `registerUser`): `"Email already exists."`
  - `409` duplicate key race on unique email index: `"Email already exists."` (via generic duplicate-key handler).
  - `429` rate limit exceeded (see note below): body sent directly by `express-rate-limit`:

```json
{
  "success": false,
  "message": "Too many authentication attempts. Please try again later."
}
```

  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 2. Login

- **Method and path:** `POST /api/auth/login`
- **What it does:** Validates credentials, compares the password with bcrypt (runs a dummy bcrypt compare when the email does not exist), creates a new `Session` (stores hashed refresh token, expiry, truncated user agent up to 500 chars, and IP address), issues an access JWT and refresh token, sets both cookies, and returns the user.
- **Authentication:** Not required. Rate-limited by `authRateLimiter` mounted at `/api/auth/login`.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** `application/json`, all fields required.

| Field | Type | Required | Rules (from `loginSchema`, `backend/src/modules/auth/auth.validation.js`) |
| --- | --- | --- | --- |
| `email` | string | yes | trimmed; min 1, max 254; valid email format; lowercased |
| `password` | string | yes | min 1, max 128 chars; UTF-8 byte length ≤ 72; cannot be only whitespace |

- **Success response:** `200 OK`

Sets cookies `accessToken` and `refreshToken` via `Set-Cookie` headers (not in the JSON body).

```json
{
  "success": true,
  "message": "Login successful.",
  "data": {
    "user": {
      "id": "ObjectId string",
      "name": "string",
      "email": "string"
    }
  }
}
```

- **Error responses:**
  - `400` validation failure: `message` is the first Zod issue's message. Schema-defined messages:
    - `"Email is required"`
    - `"Email is too long"`
    - `"Please provide a valid email"`
    - `"Password is required"`
    - `"Password is too long"`
    - `"Password cannot exceed 72 bytes"`
    - `"Password cannot contain only spaces"`
    - For missing fields or wrong types, exact text is Zod-generated: **UNCLEAR**.
  - `400` malformed JSON: `"Invalid JSON payload."`
  - `401` unknown email or wrong password: `"Invalid email or password."` (same message for both cases)
  - `429` rate limit exceeded: `{"success": false, "message": "Too many authentication attempts. Please try again later."}`
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

> **Rate limiter details** (`backend/src/app.js`): `windowMs = 15 * 60 * 1000` (15 minutes), `limit = 20`, `standardHeaders: "draft-8"`, `legacyHeaders: false`. The same limiter instance is mounted at both `/api/auth/login` and `/api/auth/register`; by default `express-rate-limit` keys by client IP and counts all requests (including successful ones), so the 20-request budget is shared across login + register per IP.

---

## 3. Refresh access token

- **Method and path:** `POST /api/auth/refresh`
- **What it does:** Reads the `refreshToken` cookie, verifies its format and HMAC signature, hashes it, and looks up a non-revoked, non-expired `Session` with that current hash. If found, verifies the session's user still exists, generates a new access JWT and a new refresh token, atomically rotates the session (`refreshTokenHash` replaced, `previousRefreshTokenHashes` set to an array containing only the immediately previous hash `[oldHash]`, `lastUsedAt` updated), sets new `accessToken` and `refreshToken` cookies, and returns success. If the token is not the current token but its hash appears in `previousRefreshTokenHashes` of an active session, reuse detection applies: if it is the most recently rotated historical token (the last entry) and `lastUsedAt` is less than 10 seconds old, it is treated as a grace-period replay and returns `401 Invalid or expired refresh token. Please login again.` without revoking; otherwise the session is revoked (`revokeReason: "reuse_detected"`) and it returns `401 Refresh token reuse detected. Please login again.`. Because each rotation replaces `previousRefreshTokenHashes` with a single hash, only the immediately previous token can qualify for the grace period; older tokens trigger reuse revocation.
- **Authentication:** Not via the `protect` middleware and no access token is required. Requires the `refreshToken` cookie (`httpOnly`), sent automatically by the client as a cookie. Not rate-limited.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

Sets rotated `accessToken` and `refreshToken` cookies via `Set-Cookie`. The new refresh cookie's `maxAge` is the remaining time until the session's `expiresAt`.

```json
{
  "success": true,
  "message": "Tokens refreshed successfully."
}
```

- **Error responses:**
  - `401` `refreshToken` cookie missing, not a string, or blank: `"Refresh token is missing."`
  - `401` token invalid, expired, revoked, or session expired/not found: `"Invalid or expired refresh token. Please login again."`
  - `401` previously rotated token detected as reuse (outside grace period or not the latest historical token), session revoked: `"Refresh token reuse detected. Please login again."`
  - `401` session valid but user no longer exists: `"User no longer exists. Please login again."`
  - `401` session not found or already expired: `"Invalid or expired refresh token. Please login again."` (including when the atomic rotation update matches no document due to a concurrent rotation)
  - `400` malformed JSON body: `"Invalid JSON payload."` (only if a malformed JSON body with `Content-Type: application/json` is sent and parsed before the handler)
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 4. Logout

- **Method and path:** `POST /api/auth/logout`
- **What it does:** If the `refreshToken` cookie is a non-empty string, verifies its format/signature, extracts the `sessionId`, and revokes the matching non-revoked session by `_id` (without comparing its `refreshTokenHash` or `previousRefreshTokenHashes`), setting `revokedAt` and `revokeReason: "logout"`. Always clears the `accessToken` and `refreshToken` cookies and returns success.
- **Authentication:** Not required; no `protect` middleware. Reads the optional `refreshToken` cookie; **does not** read or require `accessToken`. Not rate-limited.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

Clears both cookies (`Set-Cookie` with empty value, same base options `httpOnly`, `secure` in production, `sameSite: "lax"`, `path: "/"`).

```json
{
  "success": true,
  "message": "Logout successful."
}
```

- **Error responses:**
  - No token-related errors: missing, malformed, or invalid refresh cookie still returns `200` and clears cookies.
  - `400` malformed JSON body: `"Invalid JSON payload."` (only if a malformed JSON body with `Content-Type: application/json` is sent)
  - `500` `"Internal Server Error"` (e.g., database error while revoking a matching session; non-development) / underlying message in development.

---

## 5. Logout all sessions

- **Method and path:** `POST /api/auth/logout-all`
- **What it does:** Revokes every non-revoked session belonging to the authenticated user (`Session.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: now, revokeReason: "logout" } })`), including the current session. Clears the `accessToken` and `refreshToken` cookies and returns the number of sessions revoked (`modifiedCount`, or `0` if not provided).
- **Authentication:** Required (`protect` middleware; `accessToken` cookie). Same middleware checks and error responses as `GET /api/users/me` below. Not rate-limited.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

Clears both cookies (`Set-Cookie` with empty value, same base options as logout).

```json
{
  "success": true,
  "message": "Logged out from all sessions successfully.",
  "data": {
    "revokedSessions": 3
  }
}
```

`revokedSessions` is a number and may be `0` if no active sessions matched.

- **Error responses:**
  - `401` missing/invalid/expired `accessToken` cookie, or missing/revoked/expired session, or user no longer exists — same messages as `GET /api/users/me` below.
  - `400` malformed JSON body: `"Invalid JSON payload."` (only if a malformed JSON body with `Content-Type: application/json` is sent and parsed before the handler)
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 6. Get current user profile

- **Method and path:** `GET /api/users/me`
- **What it does:** Returns the authenticated user's profile fields from the `User` document loaded by `protect`.
- **Authentication:** Required (`protect` middleware). Token is sent only as the `accessToken` cookie (`httpOnly`); no `Authorization` header support.
  - Middleware checks in order:
    1. `req.cookies.accessToken` present.
    2. `jwt.verify(accessToken, process.env.ACCESS_TOKEN_SECRET)` succeeds.
    3. `Session.findOne({ _id: decoded.sid, user: decoded.sub, revokedAt: null, expiresAt: { $gt: new Date() } })` exists.
    4. `User.findById(decoded.sub)` exists.
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

```json
{
  "success": true,
  "message": "User profile fetched successfully.",
  "data": {
    "user": {
      "id": "ObjectId string",
      "name": "string",
      "email": "string",
      "createdAt": "ISO 8601 date string"
    }
  }
}
```

- **Error responses:**
  - `401` no `accessToken` cookie: `"Not authorized."`
  - `401` access token expired (`TokenExpiredError`): `"Access token has expired."`
  - `401` invalid/malformed access token (`JsonWebTokenError`): `"Invalid access token."`
  - `401` other verification failure: `"Could not verify access token."`
  - `401` session missing, revoked, or expired, or `sid`/`sub` does not match: `"Session expired or revoked. Please login again."`
  - `401` user no longer exists: `"User no longer exists. Please login again."`
  - `400` `"Invalid resource id."` (possible via `CastError` in the auth middleware's `findOne`/`findById` if a token signed with the server secret contains a malformed `sub` or `sid`; not reachable by an attacker without the secret)
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## Notes API (CRUD)

All routes in `backend/src/modules/notes/note.routes.js` are mounted at `/api/notes` and have `router.use(protect)` applied, so **every** Notes endpoint requires a valid `accessToken` cookie. There is no `Authorization: Bearer ...` support. Authentication failures return the same `401` responses listed for `GET /api/users/me` (`"Not authorized."`, `"Access token has expired."`, `"Invalid access token."`, `"Could not verify access token."`, `"Session expired or revoked. Please login again."`, `"User no longer exists. Please login again."`).

Notes are owned by the authenticated user. All queries and mutations filter by the authenticated user's `_id`, so another user's note is indistinguishable from a missing note (`404`). No Notes route is rate-limited.

### Note object shape

Notes are returned as serialized Mongoose documents from `backend/src/models/Note.js` (timestamps enabled):

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | string (ObjectId) | Generated by MongoDB |
| `title` | string | Required, trimmed, max 120 chars |
| `content` | string | Defaults to `""`, max 100,000 chars |
| `user` | string (ObjectId) | Owner user id; set server-side from `protect`, never from the request body |
| `createdAt` | string (ISO 8601) | Set by Mongoose timestamps |
| `updatedAt` | string (ISO 8601) | Set by Mongoose timestamps; updated on `PATCH` |
| `__v` | number | Mongoose version key (usually `0`) |

Validation middleware for Notes (`note.validation.js`) uses Zod and throws only the first issue's message as `400` with the standard error body. Zod object schemas strip unknown fields, so extra properties (including `user`, `_id`, `createdAt`, `updatedAt`) in the request body are ignored. For missing/wrong-type fields the exact Zod-generated message is **UNCLEAR** (not hard-coded in the repo).

---

## 7. Create note

- **Method and path:** `POST /api/notes`
- **What it does:** Validates the body with `createNoteSchema`, creates a `Note` owned by the authenticated user, and returns the created note document.
- **Authentication:** Required (`protect`, `accessToken` cookie).
- **Path parameters:** None.
- **Query parameters:** None.
- **Request body:** `application/json`.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | yes | trimmed; min 1 char, max 120 chars |
| `content` | string | no | max 100,000 chars; defaults to `""` when omitted |

- **Success response:** `201 Created`

```json
{
  "success": true,
  "message": "Note created successfully.",
  "data": {
    "_id": "675f1a2b3c4d5e6f7a8b9c0e",
    "title": "Grocery list",
    "content": "Milk, eggs, bread",
    "user": "675f1a2b3c4d5e6f7a8b9c0d",
    "createdAt": "2027-01-01T10:15:30.123Z",
    "updatedAt": "2027-01-01T10:15:30.123Z",
    "__v": 0
  }
}
```

- **Error responses:**
  - `400` Zod validation failure: `message` is the first Zod issue's message. Schema-defined messages:
    - `"Note title is required"` (title present but empty or whitespace-only after trimming)
    - `"Title cannot exceed 120 characters"`
    - `"Note content is too long"`
    - Missing `title`, or wrong types for either field, produce Zod default messages: **UNCLEAR**.
  - `400` malformed JSON body: `"Invalid JSON payload."`
  - `400` Mongoose `ValidationError`: `"Validation failed."` with `errors` array (e.g. `"Note title is required"`, `"Title cannot exceed 120 characters"`, `"Note content is too long"`), possible if Mongoose validation fails.
  - `401` authentication errors listed above.
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 8. List notes

- **Method and path:** `GET /api/notes`
- **What it does:** Returns all notes belonging to the authenticated user, sorted by `updatedAt` descending (`{ updatedAt: -1 }`). No pagination, filtering, or search is implemented.
- **Authentication:** Required (`protect`, `accessToken` cookie).
- **Path parameters:** None.
- **Query parameters:** None read (any query string is ignored).
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

```json
{
  "success": true,
  "data": [
    {
      "_id": "675f1a2b3c4d5e6f7a8b9c0e",
      "title": "Grocery list",
      "content": "Milk, eggs, bread",
      "user": "675f1a2b3c4d5e6f7a8b9c0d",
      "createdAt": "2027-01-01T10:15:30.123Z",
      "updatedAt": "2027-01-01T10:20:00.456Z",
      "__v": 0
    }
  ]
}
```

If the user has no notes, `data` is an empty array (`[]`). Unlike create/update/delete, this response has no `message` field.

- **Error responses:**
  - `401` authentication errors listed above.
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 9. Get note by ID

- **Method and path:** `GET /api/notes/:id`
- **What it does:** Validates that `:id` is a valid MongoDB ObjectId, then finds the note matching both `_id` and the authenticated user's `_id`. Returns the note.
- **Authentication:** Required (`protect`, `accessToken` cookie).
- **Path parameters:**

| Parameter | Type | Required | Rules |
| --- | --- | --- | --- |
| `id` | string | yes | MongoDB ObjectId (validated with `mongoose.isValidObjectId`) |

- **Query parameters:** None read.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

```json
{
  "success": true,
  "data": {
    "_id": "675f1a2b3c4d5e6f7a8b9c0e",
    "title": "Grocery list",
    "content": "Milk, eggs, bread",
    "user": "675f1a2b3c4d5e6f7a8b9c0d",
    "createdAt": "2027-01-01T10:15:30.123Z",
    "updatedAt": "2027-01-01T10:20:00.456Z",
    "__v": 0
  }
}
```

No `message` field is included.

- **Error responses:**
  - `400` invalid note ID: `"Invalid note ID."`
  - `400` `"Invalid resource id."` (generic `CastError` mapping, if an ID passes `isValidObjectId` but fails Mongoose casting)
  - `400` malformed JSON body: `"Invalid JSON payload."` (if a malformed JSON body is parsed before the handler, even though the route does not read the body)
  - `401` authentication errors listed above.
  - `404` note does not exist or belongs to another user: `"Note not found."`
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 10. Update note

- **Method and path:** `PATCH /api/notes/:id`
- **What it does:** Validates the body with `updateNoteSchema` (which requires at least one recognized field), validates `:id`, then updates the note matching both `_id` and the authenticated user's `_id` using `$set` with Mongoose validators enabled and returns the updated document (`new: true`). Only the supplied fields (`title` and/or `content`) are changed; `updatedAt` is updated by Mongoose timestamps.
- **Authentication:** Required (`protect`, `accessToken` cookie).
- **Path parameters:**

| Parameter | Type | Required | Rules |
| --- | --- | --- | --- |
| `id` | string | yes | MongoDB ObjectId (validated with `mongoose.isValidObjectId`) |

- **Query parameters:** None read.
- **Request body:** `application/json`; at least one of `title` or `content` must be present. Unknown fields are stripped and do not count as a field for the "at least one field" rule.

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `title` | string | no | trimmed; min 1 char, max 120 chars |
| `content` | string | no | max 100,000 chars |

- **Success response:** `200 OK`

```json
{
  "success": true,
  "message": "Note updated successfully.",
  "data": {
    "_id": "675f1a2b3c4d5e6f7a8b9c0e",
    "title": "Grocery list (updated)",
    "content": "Milk, eggs, bread, coffee",
    "user": "675f1a2b3c4d5e6f7a8b9c0d",
    "createdAt": "2027-01-01T10:15:30.123Z",
    "updatedAt": "2027-01-01T10:25:45.789Z",
    "__v": 0
  }
}
```

- **Error responses:**
  - `400` Zod validation failure: `message` is the first Zod issue's message. Schema-defined messages:
    - `"Note title cannot be empty"` (title provided but empty/whitespace-only after trimming)
    - `"Title cannot exceed 120 characters"`
    - `"Note content is too long"`
    - `"At least one field is required to update a note"` (empty object or only unknown fields)
    - Wrong types / `null` values produce Zod default messages: **UNCLEAR**.
  - `400` invalid note ID: `"Invalid note ID."` (note: body validation runs before the service's ID check, so an invalid body and invalid ID yields the body validation error first)
  - `400` `"Invalid resource id."` (generic `CastError` mapping, if applicable)
  - `400` malformed JSON body: `"Invalid JSON payload."`
  - `400` Mongoose `ValidationError`: `"Validation failed."` with `errors` array (e.g. `"Title cannot exceed 120 characters"`, `"Note content is too long"`).
  - `401` authentication errors listed above.
  - `404` note does not exist or belongs to another user: `"Note not found."`
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## 11. Delete note

- **Method and path:** `DELETE /api/notes/:id`
- **What it does:** Validates `:id`, deletes the note matching both `_id` and the authenticated user's `_id` with `findOneAndDelete`, and returns a success message without the deleted note.
- **Authentication:** Required (`protect`, `accessToken` cookie).
- **Path parameters:**

| Parameter | Type | Required | Rules |
| --- | --- | --- | --- |
| `id` | string | yes | MongoDB ObjectId (validated with `mongoose.isValidObjectId`) |

- **Query parameters:** None read.
- **Request body:** None read. Any body is ignored.
- **Success response:** `200 OK`

```json
{
  "success": true,
  "message": "Note deleted successfully."
}
```

No `data` field is included.

- **Error responses:**
  - `400` invalid note ID: `"Invalid note ID."`
  - `400` `"Invalid resource id."` (generic `CastError` mapping, if applicable)
  - `400` malformed JSON body: `"Invalid JSON payload."` (if a malformed JSON body is parsed before the handler, even though the route does not read the body)
  - `401` authentication errors listed above.
  - `404` note does not exist or belongs to another user: `"Note not found."`
  - `500` `"Internal Server Error"` (non-development) / underlying message in development.

---

## Summary table

| Method | Full path | Auth | Rate limited |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | None | Yes (15 min / 20 requests per IP, shared with login) |
| `POST` | `/api/auth/login` | None | Yes (15 min / 20 requests per IP, shared with register) |
| `POST` | `/api/auth/refresh` | `refreshToken` cookie | No |
| `POST` | `/api/auth/logout` | Optional `refreshToken` cookie | No |
| `POST` | `/api/auth/logout-all` | `accessToken` cookie (`protect`) | No |
| `GET` | `/api/users/me` | `accessToken` cookie (`protect`) | No |
| `POST` | `/api/notes` | `accessToken` cookie (`protect`) | No |
| `GET` | `/api/notes` | `accessToken` cookie (`protect`) | No |
| `GET` | `/api/notes/:id` | `accessToken` cookie (`protect`) | No |
| `PATCH` | `/api/notes/:id` | `accessToken` cookie (`protect`) | No |
| `DELETE` | `/api/notes/:id` | `accessToken` cookie (`protect`) | No |

---

## Bugs, inconsistencies, and missing routes noticed

1. **Logout does not revoke the session without a validly signed refresh cookie.**
   - `POST /api/auth/logout` only calls `logoutSession(refreshToken)` when the `refreshToken` cookie is a non-empty string that passes format/HMAC verification. If a client sends only the `accessToken` cookie (or an invalid/malformed refresh cookie), the session is not revoked and remains valid until expiry; only the client's cookies are cleared. Also, logout is not protected by `protect`, so the access token/session id is never used to revoke the session. Conversely, `logoutSession` revokes by the token's `sessionId` without checking `refreshTokenHash`/`previousRefreshTokenHashes`, so a correctly signed but rotated/old refresh token still revokes that session.

2. **Rate limiter is shared between login and register.**
   - The same `authRateLimiter` instance is mounted on both `/api/auth/login` and `/api/auth/register`, and default keying is per IP, so the 20-requests-per-15-minutes budget is combined across both endpoints. Successful requests also count (no `skipSuccessfulRequests`), so normal usage can cause `429`s.

3. **No rate limiting on refresh, logout, logout-all, or Notes routes.**
   - Only login and register use the limiter. `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, and all `/api/notes` endpoints are unlimited.

4. **Refresh rotation does not extend session lifetime.**
   - `expiresAt` is set once at login and never extended during `refreshSession`; only `lastUsedAt` is updated. The refresh cookie's `maxAge` is computed as remaining time until that original `expiresAt`, so the session eventually expires (default 30 days) regardless of refresh activity, and the cookie lifetime shrinks on each refresh. Whether this absolute-expiry behavior is intentional is **UNCLEAR**, but it may look inconsistent with a "refresh token" design.

5. **Malformed/blank refresh cookie is reported as "missing".**
   - `POST /api/auth/refresh` treats a non-string or whitespace-only `refreshToken` cookie as `"Refresh token is missing."` rather than `"Invalid or expired refresh token..."`. The test suite explicitly asserts this behavior for a malformed cookie.

6. **No validation error details on Zod failures.**
   - Controller validation throws only the first Zod issue message as `message` and does not populate the `errors` array (unlike Mongoose `ValidationError` handling in the error middleware). This is an inconsistency in error response shape for 400s.

7. **Missing routes (no code exists for these).**
   - No password reset / forgot-password / change-password routes.
   - No email verification route.
   - No user update/delete/list routes (only `GET /api/users/me`).
   - No session listing or admin session management routes (`POST /api/auth/logout-all` exists, but there is no route to list sessions; `Session.revokeReason` includes an `"admin"` enum value that is never used).
   - No dedicated `/api/auth/me` or `/api/auth/session` route; profile is only at `/api/users/me`.
   - No health-check route.
   - Register does not issue cookies/session, so clients must call login separately (likely intentional, noted for completeness).

8. **Potential orphan session on login failure.**
   - In `loginUser`, the `Session` is created before `generateAccessToken`. If JWT signing fails (e.g., missing/empty `ACCESS_TOKEN_SECRET`), the session document remains in the database even though login fails.

9. **No `trust proxy` configuration.**
   - `app.js` does not set `app.set("trust proxy", ...)`, while `login` stores `req.ip` and the rate limiter keys by IP. Behind a reverse proxy, all clients may appear as the proxy IP and share rate limits / recorded IP addresses. Deployment setup is **UNCLEAR**.

10. **Duplicate message inconsistency risk.**
    - Mongoose unique-index duplicate-key errors produce messages like `"Email already exists."` via the generic middleware, matching the explicit pre-check. However, a duplicate on `Session.refreshTokenHash` would produce `"RefreshTokenHash already exists."` with `409`; this is essentially unreachable in practice due to SHA-256 hashing of tokens containing a 32-byte random part.

11. **Notes list and read responses omit `message`.**
    - `GET /api/notes` and `GET /api/notes/:id` return `{ success, data }` without a `message` field, while create/update/delete include `message`. Delete also omits `data`. This is the actual implementation behavior, not necessarily a bug.

12. **Notes have no pagination/filtering and no rate limit.**
    - `GET /api/notes` always returns every note owned by the user sorted by `updatedAt` descending. There are no query parameters implemented.

13. **Notes body validation runs before the ID check on `PATCH`.**
    - In `note.routes.js`, `validate(updateNoteSchema)` runs before `updateNoteController`/`updateNote`, so a request with both an invalid body and invalid `:id` returns the body validation `400` first. `GET` and `DELETE` have no body validation and check the ID directly.
