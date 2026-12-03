import { IWatched, SensCritiqueAccount } from '@fethcat/shared/senscritique'
import { User } from '../models/user.js'

type IUserWatched = { name: string; watched: IWatched }

const day = 24 * 60 * 60 * 1000

function newest(a: Date | null | undefined, b: Date | null) {
  if (!a || !b) return a ?? b
  return a > b ? a : b
}

export function mergeWatched(own: IWatched, imported: IWatched[]): IWatched {
  const merged: IWatched = {}
  for (const watched of imported) {
    for (const [id, date] of Object.entries(watched)) merged[id] = newest(merged[id], date)
  }
  return { ...merged, ...own }
}

export async function getUsersWatched(names?: string[]): Promise<IUserWatched[]> {
  const users = await User.find(names ? { name: { $in: names } } : {}, { name: 1, watched: 1, senscritique: 1 }).lean<
    (IUserWatched & { senscritique?: string[] })[]
  >()
  const usernames = users.flatMap(({ senscritique = [] }) => senscritique)
  const accounts = await SensCritiqueAccount.find({ username: { $in: usernames } }, { username: 1, watched: 1 }).lean<
    { username: string; watched: IWatched }[]
  >()
  const imported = Object.fromEntries(accounts.map(({ username, watched }) => [username, watched]))
  return users.map(({ name, watched = {}, senscritique = [] }) => ({
    name,
    watched: mergeWatched(
      watched,
      senscritique.map((username) => imported[username] ?? {}),
    ),
  }))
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
