import { SCAccountModel, Watched } from '@fethcat/shared/sc'
import { User } from '../models/user.js'

type UserWatched = { name: string; watched: Watched }
type LinkedUser = UserWatched & { senscritique?: string[] }
type Account = { username: string; watched: Watched }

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

export async function getUsersWatched(names?: string[]): Promise<UserWatched[]> {
  const filter = names?.length ? { name: { $in: names } } : {}
  const projection = { name: 1, watched: 1, senscritique: 1 }
  const users = await User.find(filter, projection).lean<LinkedUser[]>()

  const usernames = users.flatMap(({ senscritique = [] }) => senscritique)
  const accountFilter = { username: { $in: usernames } }
  const accounts = await SCAccountModel.find(accountFilter, { username: 1, watched: 1 }).lean<Account[]>()
  const imported = Object.fromEntries(accounts.map(({ username, watched }) => [username, watched]))

  return users.map(({ name, watched = {}, senscritique = [] }) => {
    const linked = senscritique.map((username) => imported[username] ?? {})
    return { name, watched: mergeWatched(watched, linked) }
  })
}

export function getWatchers(): Promise<string[]> {
  return User.distinct('name')
}

export async function getWatchedIds(within: number | 'all', watchers?: string[]): Promise<number[]> {
  const since = within === 'all' ? null : Date.now() - within * day
  const users = await getUsersWatched(watchers)
  const ids = users
    .flatMap(({ watched }) => Object.entries(watched))
    .filter(([, date]) => since === null || (date !== null && date.getTime() >= since))
    .map(([id]) => Number(id))

  return [...new Set(ids)]
}
