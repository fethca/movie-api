import { Router } from 'express'
import { getStatus } from '../../src/controllers/status.js'
import { getMe, markWatched, unmarkWatched, updatePreferences } from '../../src/controllers/users.js'
import { user } from '../../src/middlewares/user.js'
import { router } from '../../src/router.js'

vi.mock('express')

describe('routes', () => {
  beforeEach(() => {
    vi.mocked(Router).mockReturnValue({
      get: vi.fn(),
      post: vi.fn(),
      use: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    } as unknown as Router)
  })

  it('should create status route', () => {
    const routes = router()
    expect(routes.get).toHaveBeenCalledWith('/status', getStatus)
  })

  it('should create user routes behind the forwarded user', () => {
    const routes = router()
    expect(routes.get).toHaveBeenCalledWith('/me', user, getMe)
    expect(routes.put).toHaveBeenCalledWith('/me/preferences', user, updatePreferences)
    expect(routes.put).toHaveBeenCalledWith('/movies/:id/watched', user, markWatched)
    expect(routes.delete).toHaveBeenCalledWith('/movies/:id/watched', user, unmarkWatched)
  })
})
