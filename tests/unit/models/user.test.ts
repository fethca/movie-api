import { User, getWatchedSince } from '../../../src/models/user.js'

describe('getWatchedSince', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-02') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should return the movies anyone watched within the given days', async () => {
    const users = [
      { watched: { 1: new Date('2026-11-30'), 2: new Date('2026-01-01') } },
      { watched: { 3: new Date('2026-11-01') } },
    ]
    vi.spyOn(User, 'find').mockReturnValue({ lean: vi.fn().mockResolvedValue(users) } as never)
    expect(await getWatchedSince(90)).toEqual([1, 3])
  })
})
