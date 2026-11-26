import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { describe, expect, it } from 'vitest'
import {
  apiBaseUrl,
  apiClient,
  scopedRequestHeaders,
} from './api-client'
import { AUTH_EXPIRED_EVENT } from '../auth/token-store'

function failingAdapter(status: number): AxiosAdapter {
  return async (config) => {
    const response = {
      data: { status: false, message: 'Request denied' },
      status,
      statusText: status === 401 ? 'Unauthorized' : 'Forbidden',
      headers: new AxiosHeaders(),
      config,
    }
    throw new AxiosError(
      'Request failed',
      AxiosError.ERR_BAD_REQUEST,
      config,
      undefined,
      response,
    )
  }
}

describe('API client configuration', () => {
  it('uses the configured Vite API URL or the deployed API fallback', () => {
    expect(apiClient.defaults.baseURL).toBe(apiBaseUrl)
    expect(apiBaseUrl).toBe(
      import.meta.env.VITE_API_BASE_URL?.trim() || 'https://apiv.gatherly.com.ng/api',
    )
  })

  it('supports scope and optional branch context without defining endpoint paths', () => {
    expect(scopedRequestHeaders('tenant', 'branch-123')).toEqual({
      'X-Gatherly-Auth-Scope': 'tenant',
      'X-Branch-ID': 'branch-123',
    })
    expect(scopedRequestHeaders('platform')).toEqual({
      'X-Gatherly-Auth-Scope': 'platform',
    })
  })

  it('clears only the request scope on 401 and preserves auth state on 403', async () => {
    const expiredScopes: string[] = []
    const listener = (event: Event) => {
      expiredScopes.push((event as CustomEvent<{ scope: string }>).detail.scope)
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, listener)

    try {
      await expect(
        apiClient.get('/auth/me', {
          headers: scopedRequestHeaders('tenant'),
          adapter: failingAdapter(401),
        }),
      ).rejects.toMatchObject({ statusCode: 401 })

      await expect(
        apiClient.get('/platform/me', {
          headers: scopedRequestHeaders('platform'),
          adapter: failingAdapter(403),
        }),
      ).rejects.toMatchObject({ statusCode: 403 })
    } finally {
      window.removeEventListener(AUTH_EXPIRED_EVENT, listener)
    }

    expect(expiredScopes).toEqual(['tenant'])
  })
})
