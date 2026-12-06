import { api } from '@/lib/api'

import type { CustomMenusConfig } from './types'

type ApiEnvelope<T> = {
  success: boolean
  message?: string
  data?: T
  issues?: { path: string; message: string }[]
}

export class CustomMenusError extends Error {
  readonly issues?: { path: string; message: string }[]

  constructor(message: string, issues?: { path: string; message: string }[]) {
    super(message)
    this.name = 'CustomMenusError'
    this.issues = issues
  }
}

function unwrap<T>(payload: ApiEnvelope<T>): T {
  if (!payload?.success || payload.data === undefined) {
    throw new CustomMenusError(
      payload?.message ?? 'Request failed',
      payload?.issues
    )
  }
  return payload.data
}

/** Public read — the sidebar needs it for signed-out visitors too. */
export async function fetchCustomMenus(): Promise<CustomMenusConfig> {
  const response = await api.get<ApiEnvelope<CustomMenusConfig>>(
    '/custom-api/menus',
    { headers: { 'Cache-Control': 'no-store' } }
  )
  return unwrap(response.data)
}

/** Admin-only. Sends the full document; the server replaces it wholesale. */
export async function saveCustomMenus(
  config: CustomMenusConfig
): Promise<CustomMenusConfig> {
  const response = await api.put<ApiEnvelope<CustomMenusConfig>>(
    '/custom-api/menus',
    { config }
  )
  return unwrap(response.data)
}

/** Admin-only. Validates without persisting, for live editor feedback. */
export async function validateCustomMenus(
  config: CustomMenusConfig
): Promise<CustomMenusConfig> {
  const response = await api.post<ApiEnvelope<{ normalized: CustomMenusConfig }>>(
    '/custom-api/menus/validate',
    { config }
  )
  return unwrap(response.data).normalized
}
