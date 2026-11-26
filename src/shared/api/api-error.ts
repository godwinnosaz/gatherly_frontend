import axios from 'axios'

export interface ApiEnvelope<T = unknown> {
  status?: boolean
  message?: string
  data?: T
  request_id?: string
}

export class ApiError extends Error {
  readonly statusCode: number | null
  readonly requestId: string | null
  readonly responseBody: unknown

  constructor(
    message: string,
    statusCode: number | null,
    requestId: string | null,
    responseBody: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.requestId = requestId
    this.responseBody = responseBody
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (axios.isAxiosError<ApiEnvelope>(error)) {
    const body = error.response?.data
    return new ApiError(
      body?.message ?? error.message ?? 'The request could not be completed.',
      error.response?.status ?? null,
      body?.request_id ?? null,
      body,
    )
  }

  if (error instanceof Error) {
    return new ApiError(error.message, null, null, null)
  }

  return new ApiError('An unexpected error occurred.', null, null, error)
}
