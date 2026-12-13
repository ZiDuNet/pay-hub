import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { api, getStatus } from '@/lib/api'

const originalGet = api.get

function respondWith(data: unknown) {
  api.get = (() => Promise.resolve({ data })) as typeof api.get
}

describe('getStatus payload handling', () => {
  beforeEach(() => {
    api.get = originalGet
  })

  afterEach(() => {
    api.get = originalGet
  })

  it('returns the status object for a well-formed response', async () => {
    respondWith({ success: true, data: { system_name: 'LeeFun' } })

    await expect(getStatus()).resolves.toEqual({ system_name: 'LeeFun' })
  })

  it('returns null instead of undefined when the payload carries no data', async () => {
    // 会话过期或网关错误页会让 body 变成空对象/字符串，
    // 此时必须返回 null：queryFn 返回 undefined 会让 React Query 抛
    // `["status"] data is undefined` 这种用户看不懂的错误。
    respondWith({ success: true })

    await expect(getStatus()).resolves.toBeNull()
  })

  it('returns null when the body is an HTML error page', async () => {
    respondWith('<!doctype html><html>502</html>')

    await expect(getStatus()).resolves.toBeNull()
  })

  it('returns null when data is an array rather than an object', async () => {
    respondWith({ success: true, data: [] })

    await expect(getStatus()).resolves.toBeNull()
  })

  it('still surfaces a failed business response', async () => {
    respondWith({ success: false, message: 'Unauthorized' })

    await expect(getStatus()).rejects.toThrow('Unauthorized')
  })
})
