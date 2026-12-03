describe('settings', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should refuse a dev user in production', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('DEV_USER', 'jay')
    await expect(import('../../src/settings.js')).rejects.toThrow('DEV_USER must not be set in production')
  })

  it('should accept a dev user outside production', async () => {
    vi.stubEnv('DEV_USER', 'jay')
    const { settings } = await import('../../src/settings.js')
    expect(settings.auth.devUser).toBe('jay')
  })
})
