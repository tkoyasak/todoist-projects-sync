import crypto from 'node:crypto'
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './todoist.ts'

const signPayload = (body: string) =>
  crypto.createHmac('sha256', env.TODOIST_CLIENT_SECRET).update(body).digest('base64')

const baseHeaders = {
  'Content-Type': 'application/json',
  'User-Agent': 'Todoist-Webhooks',
}

describe('Todoist Webhooks', async () => {
  const mockFn = vi.fn()
  const app = createApp(mockFn)
  const ctx = createExecutionContext()

  it('returns 200 on valid request', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: env.TODOIST_USER_ID,
      event_data: {
        id: 'abc123',
        name: 'Test Project',
      },
    })
    const res = await app.request(
      '/webhooks/todoist',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'X-Todoist-Hmac-SHA256': signPayload(body),
          'X-Todoist-Delivery-ID': 'delivery-1',
        },
        body,
      },
      env,
      ctx,
    )
    await waitOnExecutionContext(ctx)
    expect(res.status).toBe(200)
    expect(res.body).toBeNull()
  })

  it('returns 401 on invalid HMAC', async () => {
    const body = JSON.stringify({
      /* ... */
    })
    const res = await app.request(
      '/webhooks/todoist',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'x-todoist-hmac-sha256': 'invalid-signature',
          'x-todoist-delivery-id': 'delivery-2',
        },
        body,
      },
      env,
    )
    expect(res.status).toBe(401)
  })

  it('returns 403 on wrong user_id', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: 'wrong-user',
      event_data: {
        id: 'abc123',
        name: 'Test Project',
      },
    })
    const res = await app.request(
      'http://localhost/webhooks/todoist',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'x-todoist-hmac-sha256': signPayload(body),
          'x-todoist-delivery-id': 'delivery-3',
        },
        body,
      },
      env,
    )
    expect(res.status).toBe(403)
  })
})
