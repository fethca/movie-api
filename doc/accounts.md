# Accounts

movie-api has no login of its own. The reverse proxy authenticates people and forwards the username in a header (`USER_HEADER`, `Remote-User` by default). This is the de facto forward-auth header (Tinyauth, Authelia); set `USER_HEADER` for others such as Authentik (`X-authentik-username`).

For local development without a proxy, set `DEV_USER` in `.env`: it is used when the header is missing. It is only used when `APP_STAGE=local`.

The header is trusted as is, so movie-api must only be reachable through that proxy, and the proxy must overwrite the header on every request.

## Data

A `users` document is created on the first `GET /api/me`:

- `name`: the forwarded username
- `preferences`: free-form object, the front saves its last filters there
- `watched`: map of movie id to the date it was marked watched
- `senscritique`: the SensCritique usernames the user linked

## Routes

- `GET /me`
- `PUT /me/preferences` with `{ preferences }`
- `PUT /movies/:id/watched` with optional `{ date }` marks the movie as watched at that date, now by default
- `DELETE /movies/:id/watched`
- `PUT /me/senscritique` with `{ usernames }` links SensCritique accounts, importing the ones not known yet. It fails without linking anything if a username doesn't exist
- `GET /watchers` lists everyone whose watched movies can be hidden: app users (`user:<name>`) and linked SensCritique accounts (`senscritique:<username>`)
- `GET /movies?hideWatchedWithin=<days|all>&watchedBy=<watcher ids>` hides movies watched within the last days, or ever with `all`, by the given watchers (comma separated, everyone by default), so people sorting together don't see what one of them just saw

## SensCritique

Movie ids are SensCritique product ids, so a SensCritique collection maps directly onto watched movies. Accounts are read from the public GraphQL API (`SC_URL`) without any login, and stored once in `senscritique_accounts`, shared by every user who links them. An account nobody links anymore is deleted.

SensCritique only exposes a date when its user filled in "vu le" (`dateDone`), not when they rated the movie. So:

- the first import keeps `dateDone`, or stores the movie with no date
- a sync every `SC_SYNC_INTERVAL` (one day by default) dates movies newly seen since the last sync to the sync day, and keeps known dates
- undated movies count as seen long ago: only `hideWatchedWithin=all` hides them
