import { SensCritiqueAccount } from '@fethcat/shared/senscritique'
import { User } from '../models/user.js'

type IWatched = Record<string, Date | null>
export type IWatcher = { id: string; name: string; source: 'user' | 'senscritique' }

const day = 24 * 60 * 60 * 1000

async function getWatchedLists(): Promise<(IWatcher & { watched: IWatched })[]> {
  const users = await User.find({}, { name: 1, watched: 1 }).lean<{ name: string; watched: IWatched }[]>()
  const linked = await User.distinct('senscritique')
  const accounts = await SensCritiqueAccount.find({ username: { $in: linked } }, { username: 1, watched: 1 }).lean<
    { username: string; watched: IWatched }[]
  >()
  return [
    ...users.map(({ name, watched }) => ({ id: `user:${name}`, name, source: 'user' as const, watched })),
    ...accounts.map(({ username, watched }) => ({
      id: `senscritique:${username}`,
      name: username,
      source: 'senscritique' as const,
      watched,
    })),
  ]
}

export async function getWatchers(): Promise<IWatcher[]> {
  const lists = await getWatchedLists()
  return lists.map(({ id, name, source }) => ({ id, name, source }))
}

export async function getWatchedIds(within: number | 'all', watchers?: string[]): Promise<number[]> {
  const since = within === 'all' ? null : Date.now() - within * day
  const lists = await getWatchedLists()
  const ids = lists
    .filter(({ id }) => !watchers || watchers.includes(id))
    .flatMap(({ watched }) => Object.entries(watched))
    .filter(([, date]) => since === null || (date !== null && date.getTime() >= since))
    .map(([id]) => Number(id))
  return [...new Set(ids)]
}
