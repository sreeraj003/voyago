# Development progress

## Done: sign-up and login (22 December 2026)

The sign-in half of milestone 04, plus the parts of 01 to 03 it needs.

- Sign-up with email and password or with a phone number, confirmed by a code
- Login with either, password reset, logout, rotating refresh tokens
- App screens: welcome, sign-up, login, code entry, password reset, and a signed-in page
- Migration `20261222070000_accounts_and_sessions`: `users`, `sessions`, `refresh_tokens`, `auth_challenges`

## Not done

- **Never run against a real provider.** SMTP and Twilio need accounts. Texting Indian numbers may also need sender and template registration (DLT).
- **Not run on a physical phone or simulator.** The flow was tested in a browser, and the iOS and Android bundles build.
- Google and Apple sign-in, which need client ids.
- The rest of milestone 04: bio, photo, city, preferences, motorcycles, public profiles, and adding a second contact to an account.
- The rest of 01 and 02: the admin app and the trip, community and booking tables.
- A person who signed up by phone and loses that number has no way back in yet.
