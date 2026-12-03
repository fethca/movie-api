# Accounts

movie-api has no login of its own. The reverse proxy authenticates people and forwards the username in a header (`USER_HEADER`, `Remote-User` by default). This is the de facto forward-auth header (Tinyauth, Authelia); set `USER_HEADER` for others such as Authentik (`X-authentik-username`).

For local development without a proxy, set `DEV_USER` in `.env`: it is used when the header is missing. The release image sets `NODE_ENV=production`, and movie-api refuses to start there if `DEV_USER` is set.

The header is trusted as is, so movie-api must only be reachable through that proxy, and the proxy must overwrite the header on every request.

## Data

A `users` document is created on the first `GET /api/me`:

- `name`: the forwarded username
- `preferences`: free-form object, the front saves its last filters there
- `watched`: map of movie id to the date it was marked watched

## Routes

- `GET /me`
- `PUT /me/preferences` with `{ preferences }`
- `PUT /movies/:id/watched` with optional `{ date }` marks the movie as watched at that date, now by default
- `DELETE /movies/:id/watched`
- `GET /movies?hideWatchedWithin=<days>` hides movies anyone watched within the last days, so people sorting together don't see what one of them just saw
