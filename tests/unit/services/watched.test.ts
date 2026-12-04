import { Watched, SCAccountModel } from '@fethcat/shared/sc'
import { User } from '../../../src/models/user.js'
import { getUsersWatched, getWatchedIds, getWatchers, mergeWatched } from '../../../src/services/watched.js'

describe('mergeWatched', () => {
  it('should prefer the date set in the app, else the newest imported date', () => {
    const own = { 1: new Date('2019-01-01') }
    const imported: Watched[] = [
      { 1: new Date('2016-01-01'), 2: new Date('2020-01-01'), 3: null },
      { 2: new Date('2022-01-01'), 3: new Date('2010-01-01') },
    ]
    expect(mergeWatched(own, imported)).toEqual({
      1: new Date('2019-01-01'),
      2: new Date('2022-01-01'),
      3: new Date('2010-01-01'),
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
      watched: { 1: new Date('2019-01-01'), 2: new Date('2026-11-30'), 4: null, 5: new Date('2026-10-01') },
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
})
