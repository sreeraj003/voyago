# Architecture

One modular NestJS API, one Expo app, one PostgreSQL database. Redis holds rate limit counters.

```mermaid
flowchart LR
  App[Expo app<br/>iOS, Android, web] -->|REST /api/v1| API[NestJS API]
  API --> PG[(PostgreSQL<br/>accounts, sessions, codes)]
  API --> Redis[(Redis<br/>rate limits)]
  API --> SMTP[SMTP provider]
  API --> SMS[Twilio]
```

## Data

```mermaid
erDiagram
  users ||--o{ sessions : "signed-in devices"
  sessions ||--o{ refresh_tokens : "one per refresh"
  users {
    uuid id
    varchar username "unique, public"
    varchar email "unique, private"
    varchar phone "unique, private, E.164"
    text password_hash "Argon2id, null for phone accounts"
    enum status "ACTIVE or SUSPENDED"
  }
  auth_challenges {
    uuid id
    enum purpose "SIGNUP, LOGIN, PASSWORD_RESET"
    varchar destination
    char code_hash
    int attempts
  }
```

Tables for trips, communities, bookings and the rest arrive with their milestones. The database image already includes PostGIS for them.

## Decisions

**An account exists only after its email or phone is proven.** Sign-up details wait in `auth_challenges` until the code is entered. Nobody can reserve an address they don't control, and there are no half-made accounts.

**Responses never say whether an email or phone is registered.** Signing up with a registered email looks normal, and its owner gets a message saying they already have an account. Login codes and resets for unknown contacts answer the same as real ones. Those two are sent without waiting, because the delay would give the answer away, so a failed send appears only in the server log. Usernames are public, so a taken one is reported.

**Access tokens last 15 minutes and are checked against the session on every request.** That costs one indexed lookup and makes logout, password resets and suspensions immediate.

**Refresh tokens work once.** Using one twice ends the session, since it may mean the token was copied. The cost: if a phone loses its connection at the exact moment a refresh is answered, that person has to log in again.

**Sign-in needs Redis.** If Redis is down, sign-in returns 503. Allowing it would remove the protection against guessing.

**In a browser, the session lives in `sessionStorage`.** It ends with the tab. Phones use the system keychain. A public web version should move to an HttpOnly cookie.

**Validation lives in `packages/shared` as Zod schemas.** The app, the API and the OpenAPI document use the same rules.

## Limits

| What                         | Limit                                            |
| ---------------------------- | ------------------------------------------------ |
| Code                         | 6 digits, 10 minutes, 5 guesses                  |
| Codes per email or phone     | 5 an hour                                        |
| Requests that send a code    | 20 an hour per IP                                |
| Password guesses per account | 5 in 15 minutes from one IP, 50 an hour in total |
| Password and code checks     | 60 in 15 minutes per IP                          |
| Refreshes                    | 300 in 15 minutes per IP                         |
| Session                      | Ends after 30 days without use                   |
