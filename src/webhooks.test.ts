import crypto from 'node:crypto'
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { describe, expect, it, vi } from 'vitest'
import { webhooks } from './webhooks.ts'

const signPayload = (body: string) =>
  crypto.createHmac('sha256', env.TODOIST_CLIENT_SECRET).update(body).digest('base64')

const baseHeaders = {
  'Content-Type': 'application/json',
  'User-Agent': 'Todoist-Webhooks',
}

describe('Testing `webhooks` with successful callback', async () => {
  const mockFn = vi.fn().mockResolvedValue(true)
  const app = webhooks(mockFn)
  const ctx = createExecutionContext()

  it('`POST /webhooks` returns 200 on valid request', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: env.TODOIST_USER_ID,
      event_data: {
        id: 'abc123',
        name: 'Test Project',
        color: 'red',
      },
    })
    const res = await app.request(
      '/webhooks',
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

    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
  })

  it('`POST /webhooks` returns 200 on duplicate delivery ID', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: env.TODOIST_USER_ID,
      event_data: {
        id: 'abc123',
        name: 'Test Project',
        color: 'red',
      },
    })

    // First request
    await app.request(
      '/webhooks',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'X-Todoist-Hmac-SHA256': signPayload(body),
          'X-Todoist-Delivery-ID': 'delivery-6',
        },
        body,
      },
      env,
      ctx,
    )

    // Duplicate request
    const res = await app.request(
      '/webhooks',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'X-Todoist-Hmac-SHA256': signPayload(body),
          'X-Todoist-Delivery-ID': 'delivery-6',
        },
        body,
      },
      env,
      ctx,
    )

    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
  })
})

describe('Testing `webhooks` with failed callback', async () => {
  const mockFn = vi.fn().mockResolvedValue(false)
  const app = webhooks(mockFn)
  const ctx = createExecutionContext()

  it('`POST /webhooks` returns 500 on callback failure', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: env.TODOIST_USER_ID,
      event_data: {
        id: 'abc123',
        name: 'Test Project',
        color: 'red',
      },
    })

    const res = await app.request(
      '/webhooks',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'X-Todoist-Hmac-SHA256': signPayload(body),
          'X-Todoist-Delivery-ID': 'delivery-7',
        },
        body,
      },
      env,
      ctx,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(500)
  })
})

describe('Testing `webhooks` error cases', async () => {
  const mockFn = vi.fn().mockResolvedValue(true)
  const app = webhooks(mockFn)
  const ctx = createExecutionContext()

  it('`POST /webhooks` returns 401 on invalid HMAC', async () => {
    const body = JSON.stringify({
      event_name: 'invalid request',
    })
    const res = await app.request(
      '/webhooks',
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

    expect(res.ok).toBe(false)
    expect(res.status).toBe(401)
  })

  it('`POST /webhooks` returns 403 on wrong user_id', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      user_id: 'wrong-user',
      event_data: {
        id: 'abc123',
        name: 'Test Project',
        color: 'grape',
      },
    })
    const res = await app.request(
      '/webhooks',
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

    expect(res.ok).toBe(false)
    expect(res.status).toBe(403)
  })

  it('`POST /webhooks` returns 500 on invalid JSON', async () => {
    const res = await app.request(
      '/webhooks',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'x-todoist-hmac-sha256': signPayload('invalid json'),
          'x-todoist-delivery-id': 'delivery-4',
        },
        body: 'invalid json',
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(500)
  })

  it('`POST /webhooks` returns 400 on missing required fields', async () => {
    const body = JSON.stringify({
      event_name: 'project:added',
      // user_id is missing
      event_data: {
        name: 'Test Project',
        color: 'red',
      },
    })
    const res = await app.request(
      '/webhooks',
      {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'x-todoist-hmac-sha256': signPayload(body),
          'x-todoist-delivery-id': 'delivery-5',
        },
        body,
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(400)
  })
})
