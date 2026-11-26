export type AuthScope = 'tenant' | 'platform'

export const AUTH_EXPIRED_EVENT = 'gatherly:auth-expired'

// Keep access tokens in memory only; browser storage is intentionally not used.
export const TEMPORARY_PERSIST_AUTH_FOR_REVIEW = false

export interface AuthExpiredDetail {
  scope: AuthScope
}

export class MemoryAccessTokenStore {
  readonly scope: AuthScope
  #accessToken: string | null = null
  #user: Record<string, unknown> | null = null

  constructor(scope: AuthScope) {
    this.scope = scope
  }

  private get storageKey(): string {
    return `gatherly-review-${this.scope}`
  }

  get(): string | null {
    if (this.#accessToken) return this.#accessToken
    if (!TEMPORARY_PERSIST_AUTH_FOR_REVIEW || typeof window === 'undefined') return null
    try {
      this.#accessToken = window.sessionStorage.getItem(`${this.storageKey}-token`)
    } catch {
      return null
    }
    return this.#accessToken
  }

  set(accessToken: string): void {
    this.#accessToken = accessToken
    if (!TEMPORARY_PERSIST_AUTH_FOR_REVIEW || typeof window === 'undefined') return
    try {
      window.sessionStorage.setItem(`${this.storageKey}-token`, accessToken)
    } catch {
      // Keep the in-memory session working if browser storage is unavailable.
    }
  }

  getUser(): Record<string, unknown> | null {
    if (this.#user) return this.#user
    if (!TEMPORARY_PERSIST_AUTH_FOR_REVIEW || typeof window === 'undefined') return null
    try {
      const raw = window.sessionStorage.getItem(`${this.storageKey}-user`)
      if (!raw) return null
      const parsed: unknown = JSON.parse(raw)
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.#user = parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
    return this.#user
  }

  setUser(user: Record<string, unknown>): void {
    this.#user = user
    if (!TEMPORARY_PERSIST_AUTH_FOR_REVIEW || typeof window === 'undefined') return
    try {
      window.sessionStorage.setItem(`${this.storageKey}-user`, JSON.stringify(user))
    } catch {
      // User details remain available in memory for this page session.
    }
  }

  clear(): void {
    this.#accessToken = null
    this.#user = null
    if (typeof window === 'undefined') return
    try {
      window.sessionStorage.removeItem(`${this.storageKey}-token`)
      window.sessionStorage.removeItem(`${this.storageKey}-user`)
    } catch {
      // Clearing the in-memory session must not depend on browser storage.
    }
  }
}

export const tenantTokenStore = new MemoryAccessTokenStore('tenant')
export const platformTokenStore = new MemoryAccessTokenStore('platform')
