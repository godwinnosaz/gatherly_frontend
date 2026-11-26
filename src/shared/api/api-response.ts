import type { AxiosResponse } from 'axios'
import type { ApiEnvelope } from './api-error'

export function unwrapApiResponse<T>(response: AxiosResponse<ApiEnvelope<T> | T>): T {
  const body = response.data
  if (
    body !== null &&
    typeof body === 'object' &&
    'data' in body &&
    'status' in body
  ) {
    return body.data as T
  }
  return body as T
}
