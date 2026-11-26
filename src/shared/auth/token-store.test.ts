import { describe, expect, it } from 'vitest'
import { MemoryAccessTokenStore } from './token-store'

describe('scoped access-token stores', () => {
  it('keeps tenant and platform tokens isolated', () => {
    const tenantStore = new MemoryAccessTokenStore('tenant')
    const platformStore = new MemoryAccessTokenStore('platform')

    tenantStore.set('tenant-access-token')

    expect(tenantStore.get()).toBe('tenant-access-token')
    expect(platformStore.get()).toBeNull()

    platformStore.set('platform-access-token')
    tenantStore.clear()

    expect(tenantStore.get()).toBeNull()
    expect(platformStore.get()).toBe('platform-access-token')
  })

  it('keeps access tokens in memory only and clears the session on sign-out', () => {
    window.sessionStorage.clear()
    const store = new MemoryAccessTokenStore('tenant')
    store.set('tenant-access-token')
    store.setUser({ role: 'super_admin', email: 'admin@example.com' })

    expect(store.get()).toBe('tenant-access-token')
    expect(store.getUser()).toEqual({
      role: 'super_admin',
      email: 'admin@example.com',
    })
    expect(window.sessionStorage.getItem('gatherly-review-tenant-token')).toBeNull()
    expect(window.sessionStorage.getItem('gatherly-review-tenant-user')).toBeNull()

    store.clear()
    expect(store.get()).toBeNull()
    expect(store.getUser()).toBeNull()
  })

  it('does not share tenant and platform sessions across store instances', () => {
    const tenantStore = new MemoryAccessTokenStore('tenant')
    const platformStore = new MemoryAccessTokenStore('platform')

    tenantStore.set('tenant-access-token')
    platformStore.set('platform-access-token')

    expect(tenantStore.get()).toBe('tenant-access-token')
    expect(platformStore.get()).toBe('platform-access-token')
    expect(new MemoryAccessTokenStore('tenant').get()).toBeNull()
    expect(new MemoryAccessTokenStore('platform').get()).toBeNull()
  })
})
