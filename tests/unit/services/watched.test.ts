import { SCAccountModel } from '@fethcat/shared/sc'
import { User } from '../../../src/models/user.js'
import {
  getUsersWatched,
  getWatchedFilter,
  getWatchedIds,
  getWatchers,
  mergeWatched,
} from '../../../src/services/watched.js'

describe('mergeWatched', () => {
  it('should prefer the date set in the app, else the latest account watch with its username', () => {
    const own = { 1: new Date('2019-01-01') }
    const accounts = [
      { username: 'aaduduv', watched: { 1: new Date('2016-01-01'), 2: new Date('2017-01-01'), 3: null } },
      { username: 'JayBonneau', watched: { 2: new Date('2023-01-01'), 3: new Date('2010-01-01') } },
    ]
    expect(mergeWatched(own, accounts)).toEqual({
      1: { date: new Date('2019-01-01') },
      2: { date: new Date('2023-01-01'), by: 'JayBonneau' },
      3: { date: new Date('2010-01-01'), by: 'JayBonneau' },
    })
  })
})

describe('watched', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-02') })
    const users = [
      { name: 'jay', watched: { 1: new Date('2019-01-01'), 2: new Date('2026-11-30') }, senscritique: ['aaduduv'] },
      { name: 'zoe', watched: { 3: new Date('2026-11-01') } },
    ]
    const accounts = [
      { username: 'aaduduv', watched: { 1: new Date('2026-10-01'), 4: null, 5: new Date('2026-10-01') } },
    ]
    vi.spyOn(User, 'find').mockReturnValue({ lean: vi.fn().mockResolvedValue(users) } as never)
    vi.spyOn(SCAccountModel, 'find').mockReturnValue({ lean: vi.fn().mockResolvedValue(accounts) } as never)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should list the app users with their linked accounts as watchers', async () => {
    expect(await getWatchers()).toEqual([
      { name: 'jay', accounts: ['aaduduv'] },
      { name: 'zoe', accounts: [] },
    ])
  })

  it("should merge each user's linked accounts under their own dates", async () => {
    expect(await getUsersWatched(['jay'])).toContainEqual({
      name: 'jay',
      watched: {
        1: { date: new Date('2019-01-01') },
        2: { date: new Date('2026-11-30') },
        4: { date: null, by: 'aaduduv' },
        5: { date: new Date('2026-10-01'), by: 'aaduduv' },
      },
    })
    expect(User.find).toHaveBeenCalledWith({ name: { $in: ['jay'] } }, { name: 1, watched: 1, senscritique: 1 })
    expect(SCAccountModel.find).toHaveBeenCalledWith({ username: { $in: ['aaduduv'] } }, { username: 1, watched: 1 })
  })

  it('should hide movies watched within the given days, where the app date wins', async () => {
    expect(await getWatchedIds(90)).toEqual([2, 5, 3])
  })

  it('should hide every watched movie, undated included', async () => {
    expect(await getWatchedIds('all')).toEqual([1, 2, 4, 5, 3])
  })

  it("should hide only a linked account's movies when only that account is chosen", async () => {
    expect(await getWatchedIds('all', ['sc:aaduduv'])).toEqual([1, 4, 5])
    expect(User.find).not.toHaveBeenCalled()
    expect(SCAccountModel.find).toHaveBeenCalledWith({ username: { $in: ['aaduduv'] } }, { username: 1, watched: 1 })
  })
  it('should exclude movies watched within the given days', async () => {
    expect(await getWatchedFilter(['hide', 90])).toEqual({ id: { $nin: [2, 5, 3] } })
  })

  it('should keep only movies last watched before the given days, undated included', async () => {
    expect(await getWatchedFilter(['before', 90])).toEqual({ id: { $in: [1, 4] } })
  })

  it('should judge a chosen account on its own dates', async () => {
    expect(await getWatchedFilter(['before', 365], ['sc:aaduduv'])).toEqual({ id: { $in: [4] } })
  })
})
