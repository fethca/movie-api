import { SCAccountModel, Watched } from '@fethcat/shared/sc'
import { User } from '../models/user.js'
import { WatchedFilter } from '../types.js'

type Watch = { date: Date | null; by?: string }
type Watches = Record<string, Watch>
type UserWatches = { name: string; watched: Watches }
type LinkedUser = { name: string; watched?: Watched; senscritique?: string[] }
type Account = { username: string; watched: Watched }
type Watcher = { name: string; accounts: string[] }

const scPrefix = 'sc:'

const day = 24 * 60 * 60 * 1000

function latest(a: Watch | undefined, b: Watch) {
  if (!a?.date) return b
  if (!b.date) return a

  return a.date > b.date ? a : b
}

export function mergeWatched(own: Watched, accounts: Account[]): Watches {
  const merged: Watches = {}

  for (const { username, watched } of accounts) {
    for (const [id, date] of Object.entries(watched)) merged[id] = latest(merged[id], { date, by: username })
  }

  const owned = Object.entries(own).map(([id, date]) => [id, { date }])
  return { ...merged, ...Object.fromEntries(owned) }
}

function getAccountsWatched(usernames: string[]) {
  const filter = { username: { $in: usernames } }

  return SCAccountModel.find(filter, { username: 1, watched: 1 }).lean<Account[]>()
}

export async function getUsersWatched(names?: string[]): Promise<UserWatches[]> {
  const filter = names?.length ? { name: { $in: names } } : {}
  const projection = { name: 1, watched: 1, senscritique: 1 }
  const users = await User.find(filter, projection).lean<LinkedUser[]>()

  const usernames = users.flatMap(({ senscritique = [] }) => senscritique)
  const accounts = await getAccountsWatched(usernames)

  return users.map(({ name, watched = {}, senscritique = [] }) => {
    const linked = accounts.filter(({ username }) => senscritique.includes(username))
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
  const watches = [...users.map(({ watched }) => watched), ...accounts.map((account) => mergeWatched({}, [account]))]
  const ids = watches
    .flatMap((watched) => Object.entries(watched))
    .filter(([, { date }]) => since === null || (date !== null && date.getTime() >= since))
    .map(([id]) => Number(id))

  return [...new Set(ids)]
}

export async function getWatchedFilter([mode, days]: WatchedFilter, watchers?: string[]) {
  const recent = await getWatchedIds(days, watchers)
  if (mode === 'hide') return { id: { $nin: recent } }

  const recentIds = new Set(recent)
  const all = await getWatchedIds('all', watchers)
  const old = all.filter((id) => !recentIds.has(id))

  return { id: { $in: old } }
}
