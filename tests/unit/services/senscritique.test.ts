import { request } from '../../../src/helpers/axios.js'
import { SensCritiqueAccount } from '../../../src/models/senscritique.js'
import { fetchSensCritiqueWatched, syncSensCritique } from '../../../src/services/senscritique.js'

vi.mock('../../../src/helpers/axios.js')

function page(total: number, products: { id: number; dateDone: string | null }[]) {
  const items = products.map(({ id, dateDone }) => ({ id, otherUserInfos: { dateDone } }))
  return { data: { data: { user: { collection: { total, products: items } } } } } as never
}

describe('fetchSensCritiqueWatched', () => {
  it('should page through the seen movies with their seen date', async () => {
    vi.mocked(request)
      .mockResolvedValueOnce(page(101, [{ id: 1, dateDone: '2018-05-01' }]))
      .mockResolvedValueOnce(page(101, [{ id: 2, dateDone: null }]))
    expect(await fetchSensCritiqueWatched('aaduduv')).toEqual({ 1: new Date('2018-05-01'), 2: null })
    expect(request).toHaveBeenLastCalledWith('url', {
      method: 'POST',
      data: {
        query: expect.any(String),
        variables: { username: 'aaduduv', limit: 100, offset: 100, universe: 'movie', action: 'DONE' },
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
    vi.mocked(request).mockResolvedValue(
      page(2, [
        { id: 1, dateDone: '2018-05-01' },
        { id: 2, dateDone: null },
      ]),
    )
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
    vi.mocked(request).mockResolvedValue(
      page(3, [
        { id: 1, dateDone: null },
        { id: 2, dateDone: null },
        { id: 3, dateDone: null },
      ]),
    )
    await syncSensCritique('aaduduv')
    expect(SensCritiqueAccount.updateOne).toHaveBeenCalledWith(
      { username: 'aaduduv' },
      { watched: { 1: null, 2: new Date('2026-11-01'), 3: new Date('2026-12-02') }, syncedAt: new Date('2026-12-02') },
      { upsert: true },
    )
  })
})
