import { SCAccountModel, Watched } from '@fethcat/shared/sc'
import { User } from '../models/user.js'

type UserWatched = { name: string; watched: Watched }
type LinkedUser = UserWatched & { senscritique?: string[] }
type Account = { username: string; watched: Watched }
type Watcher = { name: string; accounts: string[] }

const scPrefix = 'sc:'

const day = 24 * 60 * 60 * 1000

function newest(a: Date | null | undefined, b: Date | null) {
  if (!a || !b) return a ?? b

  return a > b ? a : b
}

export function mergeWatched(own: Watched, imported: Watched[]): Watched {
  const merged: Watched = {}

  for (const watched of imported) {
    for (const [id, date] of Object.entries(watched)) merged[id] = newest(merged[id], date)
  }

  return { ...merged, ...own }
}

function getAccountsWatched(usernames: string[]) {
  const filter = { username: { $in: usernames } }

  return SCAccountModel.find(filter, { username: 1, watched: 1 }).lean<Account[]>()
}

export async function getUsersWatched(names?: string[]): Promise<UserWatched[]> {
  const filter = names?.length ? { name: { $in: names } } : {}
  const projection = { name: 1, watched: 1, senscritique: 1 }
  const users = await User.find(filter, projection).lean<LinkedUser[]>()

  const usernames = users.flatMap(({ senscritique = [] }) => senscritique)
  const accounts = await getAccountsWatched(usernames)
  const imported = Object.fromEntries(accounts.map(({ username, watched }) => [username, watched]))

  return users.map(({ name, watched = {}, senscritique = [] }) => {
    const linked = senscritique.map((username) => imported[username] ?? {})
    return { name, watched: mergeWatched(watched, linked) }
  })
}

export async function getWatchers(): Promise<Watcher[]> {
  const users = await User.find({}, { name: 1, senscritique: 1 }).lean<LinkedUser[]>()

  return users.map(({ name, senscritique = [] }) => ({ name, accounts: senscritique }))
}

export async function getWatchedIds(within: number | 'all', watchers: string[] = []): Promise<number[]> {
  const since = within === 'all' ? null : Date.now() - within * day
  const names = watchers.filter((watcher) => !watcher.startsWith(scPrefix))
  const accountWatchers = watchers.filter((watcher) => watcher.startsWith(scPrefix))
  const usernames = accountWatchers.map((watcher) => watcher.slice(scPrefix.length))

  const onlyAccounts = !names.length && usernames.length > 0
  const users = onlyAccounts ? [] : await getUsersWatched(names)
  const accounts = usernames.length ? await getAccountsWatched(usernames) : []
  const ids = [...users, ...accounts]
    .flatMap(({ watched }) => Object.entries(watched))
    .filter(([, date]) => since === null || (date !== null && date.getTime() >= since))
    .map(([id]) => Number(id))

  return [...new Set(ids)]
}
