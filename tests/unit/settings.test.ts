describe('settings', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('DEV_USER', 'jay')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should use the dev user locally', async () => {
    vi.stubEnv('APP_STAGE', 'local')
    const { settings } = await import('../../src/settings.js')
    expect(settings.auth.devUser).toBe('jay')
  })

  it.each(['dev', 'prod', 'test'])('should ignore the dev user in %s', async (stage) => {
    vi.stubEnv('APP_STAGE', stage)
    const { settings } = await import('../../src/settings.js')
    expect(settings.auth.devUser).toBe('')
  })
})
