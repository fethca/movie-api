import { z } from 'zod'
import { request } from '../helpers/axios.js'
import { SensCritiqueAccount } from '../models/senscritique.js'
import { settings } from '../settings.js'

const pageSize = 100

const query = `query UserCollection($username: String!, $limit: Int, $offset: Int, $universe: String, $action: ProductAction) {
  user(username: $username) {
    collection(limit: $limit, offset: $offset, universe: $universe, action: $action) {
      total
      products { id otherUserInfos(username: $username) { dateDone } }
    }
  }
}`

const collectionSchema = z.object({
  data: z.object({
    user: z
      .object({
        collection: z.object({
          total: z.number(),
          products: z.array(
            z.object({
              id: z.number(),
              otherUserInfos: z.object({ dateDone: z.coerce.date().nullable() }).nullable(),
            }),
          ),
        }),
      })
      .nullable(),
  }),
})

type IWatched = Record<string, Date | null>

export async function fetchSensCritiqueWatched(username: string): Promise<IWatched> {
  const watched: IWatched = {}
  for (let offset = 0; ; offset += pageSize) {
    const variables = { username, limit: pageSize, offset, universe: 'movie', action: 'DONE' }
    const { data } = await request(settings.senscritique.url, { method: 'POST', data: { query, variables } })
    const { user } = collectionSchema.parse(data).data
    if (!user) throw new Error(`Unknown SensCritique user ${username}`)
    for (const { id, otherUserInfos } of user.collection.products) watched[id] = otherUserInfos?.dateDone ?? null
    if (offset + pageSize >= user.collection.total) return watched
  }
}

export async function syncSensCritique(username: string): Promise<void> {
  const account = await SensCritiqueAccount.findOne({ username }).lean<{ watched: IWatched } | null>()
  const fetched = await fetchSensCritiqueWatched(username)
  const now = new Date()

  const watchedDate = (id: string, dateDone: Date | null) => {
    if (dateDone) return dateDone
    if (!account) return null
    return id in account.watched ? account.watched[id] : now
  }

  const watched = Object.fromEntries(Object.entries(fetched).map(([id, dateDone]) => [id, watchedDate(id, dateDone)]))
  await SensCritiqueAccount.updateOne({ username }, { watched, syncedAt: now }, { upsert: true })
}
