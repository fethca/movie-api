import { Request } from 'express'
import { getMe, markWatched, unmarkWatched, updatePreferences } from '../../../src/controllers/users.js'
import { User } from '../../../src/models/user.js'
import { mockReqRes } from '../../mock.js'

function request(request: object) {
  const { req, res } = mockReqRes({ user: 'jay', ...request } as unknown as Request)
  res.sendStatus = vi.fn()
  return { req, res }
}

describe('getMe', () => {
  it('should create the user on its first visit and return it', async () => {
    const user = { name: 'jay', preferences: {}, watched: {} }
    vi.spyOn(User, 'findOneAndUpdate').mockResolvedValue(user)
    const { req, res } = request({})
    await getMe(req, res)
    expect(User.findOneAndUpdate).toHaveBeenCalledWith(
      { name: 'jay' },
      { $setOnInsert: { name: 'jay' } },
      { upsert: true, new: true },
    )
    expect(res.json).toHaveBeenCalledWith({ user })
  })
})

describe('updatePreferences', () => {
  it('should replace the user preferences', async () => {
    vi.spyOn(User, 'updateOne').mockResolvedValue({} as never)
    const { req, res } = request({ body: { preferences: { sortValue: 'popularity' } } })
    await updatePreferences(req, res)
    expect(User.updateOne).toHaveBeenCalledWith(
      { name: 'jay' },
      { preferences: { sortValue: 'popularity' } },
      { upsert: true },
    )
    expect(res.sendStatus).toHaveBeenCalledWith(200)
  })
})

describe('watched', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-02') })
    vi.spyOn(User, 'updateOne').mockResolvedValue({} as never)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should mark a movie as watched now', async () => {
    const { req, res } = request({ params: { id: '42' } })
    await markWatched(req, res)
    expect(User.updateOne).toHaveBeenCalledWith(
      { name: 'jay' },
      { $set: { 'watched.42': new Date('2026-12-02') } },
      { upsert: true },
    )
  })

  it('should mark a movie as watched at the given date', async () => {
    const { req, res } = request({ params: { id: '42' }, body: { date: '2018-06-01' } })
    await markWatched(req, res)
    expect(User.updateOne).toHaveBeenCalledWith(
      { name: 'jay' },
      { $set: { 'watched.42': new Date('2018-06-01') } },
      { upsert: true },
    )
  })

  it('should unmark a watched movie', async () => {
    const { req, res } = request({ params: { id: '42' } })
    await unmarkWatched(req, res)
    expect(User.updateOne).toHaveBeenCalledWith({ name: 'jay' }, { $unset: { 'watched.42': 1 } })
  })
})
