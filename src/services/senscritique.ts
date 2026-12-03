import { z } from 'zod'
import { request } from '../helpers/axios.js'
import { SensCritiqueAccount } from '../models/senscritique.js'
import { settings } from '../settings.js'

const collectionPageSize = 1000
const feedPageSize = 2000

const userQuery = `query User($username: String!) { user(username: $username) { id } }`

const collectionQuery = `query UserCollection($username: String!, $limit: Int, $offset: Int, $universe: String, $action: ProductAction) {
  user(username: $username) {
    id
    collection(limit: $limit, offset: $offset, universe: $universe, action: $action) {
      total
      products { id dateRelease dateReleaseOriginal yearOfProduction otherUserInfos(username: $username) { dateDone } }
    }
  }
}`

const feedQuery = `query Feed($limit: Int, $offset: Int, $universes: [String], $userId: Int) {
  feed(grouped: false, limit: $limit, offset: $offset, universes: $universes, userId: $userId) {
    feeds { dateCreation rating product { id } }
  }
}`

const userSchema = z.object({ data: z.object({ user: z.object({ id: z.number() }).nullable() }) })

const collectionSchema = z.object({
  data: z.object({
    user: z
      .object({
        id: z.number(),
        collection: z.object({
          total: z.number(),
          products: z.array(
            z.object({
              id: z.number(),
              dateRelease: z.string().nullable(),
              dateReleaseOriginal: z.string().nullable(),
              yearOfProduction: z.number().nullable(),
              otherUserInfos: z.object({ dateDone: z.coerce.date().nullable() }).nullable(),
            }),
          ),
        }),
      })
      .nullable(),
  }),
})

const feedSchema = z.object({
  data: z.object({
    feed: z.array(
      z.object({
        feeds: z.array(
          z.object({
            dateCreation: z.coerce.date(),
            rating: z.number().nullable(),
            product: z.object({ id: z.number() }).nullable(),
          }),
        ),
      }),
    ),
  }),
})

type IWatched = Record<string, Date | null>

async function graphql(query: string, variables: object): Promise<unknown> {
  const { data } = await request(settings.senscritique.url, { method: 'POST', data: { query, variables } })
  return data
}

export async function checkSensCritiqueUser(username: string): Promise<void> {
  const { user } = userSchema.parse(await graphql(userQuery, { username })).data
  if (!user) throw new Error(`Unknown SensCritique user ${username}`)
}

type ISeen = { dateDone: Date | null; release: Date | null }

async function fetchCollection(username: string): Promise<{ userId: number; seen: Record<string, ISeen> }> {
  const seen: Record<string, ISeen> = {}
  for (let offset = 0; ; offset += collectionPageSize) {
    const variables = { username, limit: collectionPageSize, offset, universe: 'movie', action: 'DONE' }
    const { user } = collectionSchema.parse(await graphql(collectionQuery, variables)).data
    if (!user) throw new Error(`Unknown SensCritique user ${username}`)
    for (const { id, dateRelease, dateReleaseOriginal, yearOfProduction, otherUserInfos } of user.collection.products) {
      const release = dateReleaseOriginal ?? dateRelease ?? (yearOfProduction && `${yearOfProduction}-01-01`)
      seen[id] = { dateDone: otherUserInfos?.dateDone ?? null, release: release ? new Date(release) : null }
    }
    if (offset + collectionPageSize >= user.collection.total) return { userId: user.id, seen }
  }
}

async function fetchRatingDates(userId: number): Promise<Record<string, Date>> {
  const dates: Record<string, Date> = {}
  for (let offset = 0; ; offset += feedPageSize) {
    const variables = { limit: feedPageSize, offset, universes: ['movie'], userId }
    const groups = feedSchema.parse(await graphql(feedQuery, variables)).data.feed
    for (const { dateCreation, rating, product } of groups.flatMap(({ feeds }) => feeds)) {
      if (rating === null || !product) continue
      if (!dates[product.id] || dates[product.id] < dateCreation) dates[product.id] = dateCreation
    }
    if (groups.length < feedPageSize) return dates
  }
}

export async function fetchSensCritiqueWatched(username: string): Promise<Record<string, ISeen & { rated?: Date }>> {
  const { userId, seen } = await fetchCollection(username)
  const ratingDates = await fetchRatingDates(userId)
  return Object.fromEntries(Object.entries(seen).map(([id, movie]) => [id, { ...movie, rated: ratingDates[id] }]))
}

export async function syncSensCritique(username: string): Promise<void> {
  const account = await SensCritiqueAccount.findOne({ username }).lean<{ watched: IWatched; syncedAt?: Date } | null>()
  const fetched = await fetchSensCritiqueWatched(username)
  if (account && !Object.keys(fetched).length) return
  const now = new Date()
  const known = account?.watched ?? {}
  const firstSync = !account?.syncedAt

  const watchedDate = (id: string, { dateDone, rated, release }: ISeen & { rated?: Date }) => {
    if (dateDone || rated) return dateDone ?? rated
    if (!firstSync && !(id in known)) return now
    return known[id] ?? release
  }

  const watched = Object.fromEntries(Object.entries(fetched).map(([id, movie]) => [id, watchedDate(id, movie)]))
  await SensCritiqueAccount.updateOne({ username }, { watched, syncedAt: now }, { upsert: true })
}
