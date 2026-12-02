# Accounts

movie-api has no login of its own. The reverse proxy authenticates people and forwards the username in a header (`USER_HEADER`, `X-Forwarded-User` by default). This works with Traefik basic auth (`headerField`) or any forward-auth SSO such as Authentik (`X-authentik-username`), Authelia (`Remote-User`) or Pocket ID.

The header is trusted as is, so movie-api must only be reachable through that proxy, and the proxy must overwrite the header on every request.

## Data

A `users` document is created on the first `GET /api/me`:

- `name`: the forwarded username
- `preferences`: free-form object, the front saves its last filters there
- `watched`: map of movie id to the date it was marked watched

## Routes

- `GET /me`
- `PUT /me/preferences` with `{ preferences }`
- `PUT /movies/:id/watched` marks the movie as watched now
- `DELETE /movies/:id/watched`
- `GET /movies?hideWatchedWithin=<days>` hides movies anyone watched within the last days, so people sorting together don't see what one of them just saw
