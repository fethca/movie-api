import { request } from '../../../src/helpers/axios.js'
import { SensCritiqueAccount } from '../../../src/models/senscritique.js'
import { fetchSensCritiqueWatched, syncSensCritique } from '../../../src/services/senscritique.js'

vi.mock('../../../src/helpers/axios.js')

type IProduct = { id: number; dateDone: string | null }
type IFeed = { id: number; rating: number | null; dateCreation: string }

function mockSensCritique(collection: IProduct[], feeds: IFeed[] = [], total = collection.length) {
  vi.mocked(request).mockImplementation((_url, { data }) => {
    const { query, variables } = data
    if (query.includes('UserCollection')) {
      const page = total > 100 ? (variables.offset ? collection.slice(1) : collection.slice(0, 1)) : collection
      const products = page.map(({ id, dateDone }) => ({ id, otherUserInfos: { dateDone } }))
      return Promise.resolve({ data: { data: { user: { id: 42, collection: { total, products } } } } } as never)
    }
    const items = feeds.map(({ id, rating, dateCreation }) => ({ dateCreation, rating, product: { id } }))
    return Promise.resolve({ data: { data: { feed: [{ feeds: items }] } } } as never)
  })
}

describe('fetchSensCritiqueWatched', () => {
  it('should page through the seen movies', async () => {
    mockSensCritique(
      [
        { id: 1, dateDone: null },
        { id: 2, dateDone: null },
      ],
      [],
      101,
    )
    expect(await fetchSensCritiqueWatched('aaduduv')).toEqual({ 1: null, 2: null })
    expect(request).toHaveBeenCalledWith('url', {
      method: 'POST',
      data: {
        query: expect.stringContaining('UserCollection'),
        variables: { username: 'aaduduv', limit: 100, offset: 100, universe: 'movie', action: 'DONE' },
      },
    })
  })

  it('should date seen movies with their seen date, else their latest rating', async () => {
    mockSensCritique(
      [
        { id: 1, dateDone: '2018-05-01' },
        { id: 2, dateDone: null },
        { id: 3, dateDone: null },
      ],
      [
        { id: 1, rating: 7, dateCreation: '2024-01-01' },
        { id: 2, rating: 6, dateCreation: '2019-01-01' },
        { id: 2, rating: 8, dateCreation: '2021-01-01' },
        { id: 3, rating: null, dateCreation: '2022-01-01' },
      ],
    )
    expect(await fetchSensCritiqueWatched('aaduduv')).toEqual({
      1: new Date('2018-05-01'),
      2: new Date('2021-01-01'),
      3: null,
    })
    expect(request).toHaveBeenCalledWith('url', {
      method: 'POST',
      data: {
        query: expect.stringContaining('Feed'),
        variables: { limit: 200, offset: 0, universes: ['movie'], userId: 42 },
      },
    })
  })

  it('should fail on an unknown user', async () => {
    vi.mocked(request).mockResolvedValue({ data: { data: { user: null } } } as never)
    await expect(fetchSensCritiqueWatched('nobody')).rejects.toThrow('Unknown SensCritique user nobody')
  })
})

describe('syncSensCritique', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-02') })
    vi.spyOn(SensCritiqueAccount, 'updateOne').mockResolvedValue({} as never)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should import a new account without inventing dates', async () => {
    vi.spyOn(SensCritiqueAccount, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as never)
    mockSensCritique([
      { id: 1, dateDone: '2018-05-01' },
      { id: 2, dateDone: null },
    ])
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      { watched: { 1: new Date('2018-05-01'), 2: null }, syncedAt: new Date('2026-12-02') },
      { upsert: true },
    )
  })

  it('should date newly seen movies to the sync day and keep known ones', async () => {
    const account = { watched: { 1: null, 2: new Date('2026-11-01') } }
    vi.spyOn(SensCritiqueAccount, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(account) } as never)
    mockSensCritique([
      { id: 1, dateDone: null },
      { id: 2, dateDone: null },
      { id: 3, dateDone: null },
    ])
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      { watched: { 1: null, 2: new Date('2026-11-01'), 3: new Date('2026-12-02') }, syncedAt: new Date('2026-12-02') },
      { upsert: true },
    )
  })

  it('should keep the known movies when SensCritique returns none', async () => {
    const account = { watched: { 1: null } }
    vi.spyOn(SensCritiqueAccount, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(account) } as never)
    mockSensCritique([])
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).not.toHaveBeenCalled()
  })
})
