import { mockAction } from '@fethcat/logger'
import { SensCritiqueAccount, fetchSensCritiqueUserId, syncSensCritique } from '@fethcat/shared/senscritique'
import { Request } from 'express'
import {
  getMe,
  getWatchers,
  markWatched,
  unmarkWatched,
  updatePreferences,
  updateSensCritique,
} from '../../../src/controllers/users.js'
import { User } from '../../../src/models/user.js'
import { getUsersWatched, getWatchers as watchers } from '../../../src/services/watched.js'
import { mockReqRes } from '../../mock.js'

vi.mock('@fethcat/shared/senscritique', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSensCritiqueUserId: vi.fn(),
  syncSensCritique: vi.fn(),
}))
vi.mock('../../../src/services/watched.js')

function request(request: object) {
  const { req, res } = mockReqRes({ user: 'jay', ...request } as unknown as Request)
  res.sendStatus = vi.fn()
  return { req, res }
}

describe('getMe', () => {
  it('should create the user on its first visit and return it', async () => {
    const user = { name: 'jay', preferences: {}, watched: {} }
    vi.spyOn(User, 'findOneAndUpdate').mockResolvedValue(user)
    vi.mocked(getUsersWatched).mockResolvedValue([{ name: 'jay', watched: {} }])
    const { req, res } = request({})
    await getMe(req, res)
    expect(User.findOneAndUpdate).toHaveBeenCalledWith(
      { name: 'jay' },
      { $setOnInsert: { name: 'jay' } },
      { upsert: true, new: true },
    )
    expect(res.json).toHaveBeenCalledWith({ user })
  })

  it('should return the watched movies merged with the linked accounts', async () => {
    vi.spyOn(User, 'findOneAndUpdate').mockResolvedValue({ name: 'jay', watched: {} })
    vi.mocked(getUsersWatched).mockResolvedValue([{ name: 'jay', watched: { 1: new Date('2016-01-01') } }])
    const { req, res } = request({})
    await getMe(req, res)
    expect(getUsersWatched).toHaveBeenCalledWith(['jay'])
    expect(res.json).toHaveBeenCalledWith({ user: { name: 'jay', watched: { 1: new Date('2016-01-01') } } })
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

describe('updateSensCritique', () => {
  beforeEach(() => {
    vi.spyOn(SensCritiqueAccount, 'distinct').mockImplementation(
      (_field, filter) => Promise.resolve(filter ? ['aaduduv'] : ['aaduduv', 'failed']) as never,
    )
    vi.spyOn(User, 'distinct').mockResolvedValue(['aaduduv', 'zoe'] as never)
    vi.spyOn(User, 'updateOne').mockResolvedValue({} as never)
    vi.spyOn(SensCritiqueAccount, 'insertMany').mockResolvedValue([] as never)
  })

  it('should link the accounts and answer before importing the new ones', async () => {
    const { req, res } = request({ body: { usernames: ['aaduduv', 'zoe'] } })
    await updateSensCritique(req, res)
    expect(fetchSensCritiqueUserId).toHaveBeenCalledWith('url', 'zoe')
    expect(User.updateOne).toHaveBeenCalledWith({ name: 'jay' }, { senscritique: ['aaduduv', 'zoe'] }, { upsert: true })
    expect(SensCritiqueAccount.insertMany).toHaveBeenCalledWith([{ username: 'zoe' }])
    expect(res.sendStatus).toHaveBeenCalledWith(202)
    expect(syncSensCritique).toHaveBeenCalledTimes(1)
    expect(syncSensCritique).toHaveBeenCalledWith('url', 'zoe')
  })

  it('should retry importing an account whose import failed', async () => {
    const { req, res } = request({ body: { usernames: ['aaduduv', 'failed'] } })
    await updateSensCritique(req, res)
    expect(fetchSensCritiqueUserId).not.toHaveBeenCalled()
    expect(SensCritiqueAccount.insertMany).toHaveBeenCalledWith([])
    expect(syncSensCritique).toHaveBeenCalledWith('url', 'failed')
  })

  it('should ignore duplicate usernames', async () => {
    const { req, res } = request({ body: { usernames: ['zoe', 'zoe'] } })
    await updateSensCritique(req, res)
    expect(User.updateOne).toHaveBeenCalledWith({ name: 'jay' }, { senscritique: ['zoe'] }, { upsert: true })
    expect(SensCritiqueAccount.insertMany).toHaveBeenCalledWith([{ username: 'zoe' }])
  })

  it('should keep the imported list of an unlinked account', async () => {
    vi.spyOn(SensCritiqueAccount, 'deleteMany')
    const { req, res } = request({ body: { usernames: [] } })
    await updateSensCritique(req, res)
    expect(SensCritiqueAccount.deleteMany).not.toHaveBeenCalled()
  })

  it('should not link an unknown account', async () => {
    vi.mocked(fetchSensCritiqueUserId).mockRejectedValue(new Error('Unknown SensCritique user zoe'))
    const { req, res } = request({ body: { usernames: ['zoe'] } })
    res.status = vi.fn().mockReturnValue({ send: vi.fn() })
    await updateSensCritique(req, res)
    expect(User.updateOne).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(500)
  })

  it('should log a failed import', async () => {
    vi.mocked(syncSensCritique).mockRejectedValue(new Error('500'))
    const { req, res } = request({ body: { usernames: ['zoe'] } })
    const { failure } = mockAction(req.logger)
    await updateSensCritique(req, res)
    await vi.waitFor(() => expect(failure).toHaveBeenCalledWith(new Error('500')))
  })
})

describe('getWatchers', () => {
  it('should return the watchers', async () => {
    const list = ['jay', 'zoe']
    vi.mocked(watchers).mockResolvedValue(list as never)
    const { req, res } = request({})
    await getWatchers(req, res)
    expect(res.json).toHaveBeenCalledWith({ watchers: list })
  })
})
