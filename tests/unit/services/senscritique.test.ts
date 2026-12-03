import { request } from '../../../src/helpers/axios.js'
import { SensCritiqueAccount } from '../../../src/models/senscritique.js'
import {
  checkSensCritiqueUser,
  fetchSensCritiqueWatched,
  syncSensCritique,
} from '../../../src/services/senscritique.js'

vi.mock('../../../src/helpers/axios.js')

type IProduct = { id: number; dateDone?: string; dateRelease?: string; yearOfProduction?: number }
type IFeed = { id: number; rating: number | null; dateCreation: string }

function mockSensCritique(collection: IProduct[], feeds: IFeed[] = [], total = collection.length) {
  vi.mocked(request).mockImplementation((_url, { data }) => {
    const { query, variables } = data
    if (query.includes('UserCollection')) {
      const page = total > 1000 ? (variables.offset ? collection.slice(1) : collection.slice(0, 1)) : collection
      const products = page.map(({ id, dateDone = null, dateRelease = null, yearOfProduction = null }) => ({
        id,
        dateRelease,
        dateReleaseOriginal: null,
        yearOfProduction,
        otherUserInfos: { dateDone },
      }))
      return Promise.resolve({ data: { data: { user: { id: 42, collection: { total, products } } } } } as never)
    }
    const items = feeds.map(({ id, rating, dateCreation }) => ({ dateCreation, rating, product: { id } }))
    return Promise.resolve({ data: { data: { feed: [{ feeds: items }] } } } as never)
  })
}

describe('checkSensCritiqueUser', () => {
  it('should accept an existing user', async () => {
    vi.mocked(request).mockResolvedValue({ data: { data: { user: { id: 42 } } } } as never)
    await expect(checkSensCritiqueUser('aaduduv')).resolves.toBeUndefined()
  })

  it('should fail on an unknown user', async () => {
    vi.mocked(request).mockResolvedValue({ data: { data: { user: null } } } as never)
    await expect(checkSensCritiqueUser('nobody')).rejects.toThrow('Unknown SensCritique user nobody')
  })
})

describe('fetchSensCritiqueWatched', () => {
  it('should page through the seen movies', async () => {
    mockSensCritique([{ id: 1 }, { id: 2 }], [], 1001)
    expect(Object.keys(await fetchSensCritiqueWatched('aaduduv'))).toEqual(['1', '2'])
    expect(request).toHaveBeenCalledWith('url', {
      method: 'POST',
      data: {
        query: expect.stringContaining('UserCollection'),
        variables: { username: 'aaduduv', limit: 1000, offset: 1000, universe: 'movie', action: 'DONE' },
      },
    })
  })

  it('should return the seen date, the latest rating date and the release date', async () => {
    mockSensCritique(
      [
        { id: 1, dateDone: '2018-05-01', dateRelease: '2010-01-01' },
        { id: 2, yearOfProduction: 1999 },
      ],
      [
        { id: 2, rating: 6, dateCreation: '2019-01-01' },
        { id: 2, rating: 8, dateCreation: '2021-01-01' },
        { id: 1, rating: null, dateCreation: '2022-01-01' },
      ],
    )
    expect(await fetchSensCritiqueWatched('aaduduv')).toEqual({
      1: { dateDone: new Date('2018-05-01'), release: new Date('2010-01-01'), rated: undefined },
      2: { dateDone: null, release: new Date('1999-01-01'), rated: new Date('2021-01-01') },
    })
    expect(request).toHaveBeenCalledWith('url', {
      method: 'POST',
      data: {
        query: expect.stringContaining('Feed'),
        variables: { limit: 2000, offset: 0, universes: ['movie'], userId: 42 },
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

  function mockAccount(account: object | null) {
    vi.spyOn(SensCritiqueAccount, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(account) } as never)
  }

  it('should date a first import by seen date, else rating date, else release date', async () => {
    mockAccount({ username: 'aaduduv', watched: {} })
    mockSensCritique(
      [
        { id: 1, dateDone: '2018-05-01', dateRelease: '2010-01-01' },
        { id: 2, dateRelease: '2010-01-01' },
        { id: 3, dateRelease: '2010-01-01' },
        { id: 4 },
      ],
      [{ id: 2, rating: 7, dateCreation: '2021-01-01' }],
    )
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      {
        watched: { 1: new Date('2018-05-01'), 2: new Date('2021-01-01'), 3: new Date('2010-01-01'), 4: null },
        syncedAt: new Date('2026-12-02'),
      },
      { upsert: true },
    )
  })

  it('should date newly seen movies to the sync day and keep known ones', async () => {
    mockAccount({ watched: { 1: new Date('2026-11-01'), 2: null }, syncedAt: new Date('2026-12-01') })
    mockSensCritique([{ id: 1 }, { id: 2, dateRelease: '2010-01-01' }, { id: 3, dateRelease: '2010-01-01' }])
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      {
        watched: { 1: new Date('2026-11-01'), 2: new Date('2010-01-01'), 3: new Date('2026-12-02') },
        syncedAt: new Date('2026-12-02'),
      },
      { upsert: true },
    )
  })

  it('should keep the known movies when SensCritique returns none', async () => {
    mockAccount({ watched: { 1: null } })
    mockSensCritique([])
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).not.toHaveBeenCalled()
  })
})
