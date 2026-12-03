import { SensCritiqueAccount } from '@fethcat/shared/senscritique'
import { User } from '../../../src/models/user.js'
import { getWatchedIds, getWatchers } from '../../../src/services/watched.js'

describe('watched', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-02') })
    const users = [
      { name: 'jay', watched: { 1: new Date('2026-11-30'), 2: new Date('2020-01-01') } },
      { name: 'zoe', watched: { 3: new Date('2026-11-01') } },
    ]
    const accounts = [{ username: 'aaduduv', watched: { 1: null, 4: null, 5: new Date('2026-10-01') } }]
    vi.spyOn(User, 'find').mockReturnValue({ lean: vi.fn().mockResolvedValue(users) } as never)
    vi.spyOn(User, 'distinct').mockResolvedValue(['aaduduv'] as never)
    vi.spyOn(SensCritiqueAccount, 'find').mockReturnValue({ lean: vi.fn().mockResolvedValue(accounts) } as never)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should list app users and SensCritique accounts as watchers', async () => {
    expect(await getWatchers()).toEqual([
      { id: 'user:jay', name: 'jay', source: 'user' },
      { id: 'user:zoe', name: 'zoe', source: 'user' },
      { id: 'senscritique:aaduduv', name: 'aaduduv', source: 'senscritique' },
    ])
  })

  it('should return the movies anyone watched within the given days, skipping undated ones', async () => {
    expect(await getWatchedIds(90)).toEqual([1, 3, 5])
  })

  it('should return every movie anyone watched, undated included', async () => {
    expect(await getWatchedIds('all')).toEqual([1, 2, 3, 4, 5])
  })

  it('should only read linked accounts', async () => {
    await getWatchers()
    expect(SensCritiqueAccount.find).toHaveBeenCalledWith(
      { username: { $in: ['aaduduv'] } },
      { username: 1, watched: 1 },
    )
  })

  it('should only count the chosen watchers', async () => {
    expect(await getWatchedIds('all', ['user:zoe', 'senscritique:aaduduv'])).toEqual([3, 1, 4, 5])
  })
})
