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
- `PUT /me/senscritique` with `{ usernames }` links SensCritique accounts. It checks that new usernames exist (and fails without linking anything otherwise), answers `202`, then imports the new accounts in the background, which takes a few seconds
- `GET /watchers` lists the app users whose watched movies can be hidden, each with the SensCritique accounts they linked: `[{ name, accounts }]`
- `GET /movies?hideWatchedWithin=<days|all>&watchedBy=<watcher ids>` hides movies watched within the last days, or ever with `all`, by the given watchers (comma separated, everyone by default). A user name counts that user with their linked accounts; `sc:<username>` counts only that SensCritique account, so people sorting together don't see what one of them just saw

## Watched date

A user's watched date for a movie is the one they set in the app, else the newest date from the SensCritique accounts they linked. `GET /me` returns these merged dates, and the filter uses them, so each user counts as one person. Clearing a date set in the app brings the imported one back.

## SensCritique

Movie ids are SensCritique product ids, so a SensCritique collection maps directly onto watched movies. Accounts are read from the public GraphQL API (`SC_URL`) without any login, through `@fethcat/shared/sc`, and stored once in `senscritique_accounts`, shared by every user who links them. Unlinking an account keeps its imported list, which only counts while some user links it.

A seen movie is dated, in order of preference, by:

1. the "vu le" date its user filled in (`dateDone`), rarely set
2. the date of its latest rating in the user's public activity feed (`Feed` query, by user id). This is the rating date, which can be later than the viewing. The feed misses some movies, about a third for the account tested
3. on later syncs, the sync day for a movie newly seen since the last sync
4. the date already known
5. the movie's release date (original, else French, else January 1st of its production year), assuming people saw it when it came out. A date set by hand in the app is stored on the user and still counts

movie-api only runs the first import. movie-scrapper syncs linked accounts every night: only the activity newer than the last one seen, with a full sync once a week since the feed misses some movies. These are undocumented SensCritique APIs, so they can change without notice.
