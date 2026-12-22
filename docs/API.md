# API

Base path `/api/v1`, JSON only. Outside production, `/api/docs` has the full request and response shapes.

| Route                        | Does                                                                 |
| ---------------------------- | -------------------------------------------------------------------- |
| `GET /health`                | The process is up                                                    |
| `GET /health/ready`          | PostgreSQL and Redis are reachable, else 503                         |
| `GET /auth/methods`          | Whether email and phone sign-in have a provider                      |
| `POST /auth/signup/email`    | Name, username, email, password. Sends a code, returns `challengeId` |
| `POST /auth/signup/phone`    | Name, username, phone. Sends a code, returns `challengeId`           |
| `POST /auth/login/email`     | Email and password. Returns a session                                |
| `POST /auth/login/phone`     | Phone. Sends a code, returns `challengeId`                           |
| `POST /auth/verify`          | `challengeId` and code. Finishes a sign-up or phone login            |
| `POST /auth/code/resend`     | `challengeId`. Replaces the code                                     |
| `POST /auth/password/forgot` | Email. Sends a code, returns `challengeId`                           |
| `POST /auth/password/reset`  | `challengeId`, code, new password. Ends every session                |
| `POST /auth/refresh`         | Refresh token. Returns a new session; the old token stops working    |
| `POST /auth/logout`          | Refresh token. Ends that session                                     |
| `GET /auth/me`               | The signed-in person’s own account. Needs a bearer token             |

Routes need `Authorization: Bearer <accessToken>` unless they are marked `@Public()` in the code.

## Conventions

- A success returns the resource itself, without a wrapper.
- An error returns `{ "error": { "code", "message", "details", "requestId" } }`. Branch on `code` (listed in `packages/shared/src/errors.ts`). `message` can be shown to people. `details` names the fields that failed.
- A 429 has a `Retry-After` header, in seconds.
- Every response has an `X-Request-Id` that matches the server log.
- Times are ISO 8601 in UTC. Ids are UUIDs.
