import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { normalizeApiError } from './api-error'
import {
  AUTH_EXPIRED_EVENT,
  platformTokenStore,
  tenantTokenStore,
  type AuthScope,
} from '../auth/token-store'

const AUTH_SCOPE_HEADER = 'X-Gatherly-Auth-Scope'
const DEFAULT_API_BASE_URL = 'https://apiv.gatherly.com.ng/api'

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: 30_000,
  headers: {
    Accept: 'application/json',
  },
})

const requestScopes = new WeakMap<InternalAxiosRequestConfig, AuthScope>()

export function scopedRequestHeaders(scope: AuthScope, branchId?: string): Record<string, string> {
  return {
    [AUTH_SCOPE_HEADER]: scope,
    ...(branchId?.trim() ? { 'X-Branch-ID': branchId.trim() } : {}),
  }
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const requestedScope = config.headers.get(AUTH_SCOPE_HEADER)
  config.headers.delete(AUTH_SCOPE_HEADER)

  if (requestedScope === 'tenant' || requestedScope === 'platform') {
    requestScopes.set(config, requestedScope)
    const token =
      requestedScope === 'tenant' ? tenantTokenStore.get() : platformTokenStore.get()
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`)
    } else {
      config.headers.delete('Authorization')
    }
  }

  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const scope = error.config ? requestScopes.get(error.config) : undefined
    if (error.response?.status === 401 && scope && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(AUTH_EXPIRED_EVENT, {
          detail: { scope },
        }),
      )
    }
    return Promise.reject(normalizeApiError(error))
  },
)
