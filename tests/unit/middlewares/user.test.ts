import { Request } from 'express'
import { user } from '../../../src/middlewares/user.js'
import { mockReqRes } from '../../mock.js'

function request(name?: string) {
  const { req, res, next } = mockReqRes({ header: vi.fn().mockReturnValue(name) } as unknown as Request)
  res.sendStatus = vi.fn()
  return { req, res, next }
}

describe('user', () => {
  it('should take the user forwarded by the reverse proxy', () => {
    const { req, res, next } = request('jay')
    user(req, res, next)
    expect(req.header).toHaveBeenCalledWith('X-Forwarded-User')
    expect(req.user).toBe('jay')
    expect(next).toHaveBeenCalled()
  })

  it('should reject requests without a forwarded user', () => {
    const { req, res, next } = request()
    user(req, res, next)
    expect(res.sendStatus).toHaveBeenCalledWith(401)
    expect(next).not.toHaveBeenCalled()
  })
})
