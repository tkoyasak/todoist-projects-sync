import { env, fetchMock } from 'cloudflare:test'
import { sign } from 'hono/jwt'
import { parseSigned, serializeSigned } from 'hono/utils/cookie'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { oauth } from './oauth.ts'

describe('Testing `oauth`', async () => {
  beforeAll(() => {
    fetchMock.activate()
    fetchMock.disableNetConnect()
  })

  afterEach(() => fetchMock.assertNoPendingInterceptors())

  const app = oauth

  const now = Math.floor(Date.now() / 1000)
  const token = await sign(
    {
      exp: now + 60 * 10,
      iat: now,
    },
    env.JWT_SECRET,
  )
  const serializedAuth = await serializeSigned('__Host-session', token, env.COOKIE_SECRET, {
    path: '/',
    prefix: 'host',
    secure: true,
  })

  it('`GET /authorize` returns error response on request without session cookie', async () => {
    const res = await app.request(
      '/authorize',
      {
        method: 'GET',
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(401)
    expect(await res.text()).toBe('Unauthorized')
  })

  it('`GET /authorize` returns 200 and html content', async () => {
    const res = await app.request(
      '/authorize',
      {
        method: 'GET',
        headers: {
          Cookie: serializedAuth,
        },
      },
      env,
    )

    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=UTF-8')
  })

  it('`POST /authorize` returns cookie and redirect response on valid request', async () => {
    const res = await app.request(
      '/authorize',
      {
        method: 'POST',
        headers: {
          Cookie: serializedAuth,
        },
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(302)

    const cookie = res.headers.getSetCookie()
    expect(cookie[0]).toMatch(
      /^__Host-state=.*; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    )

    const state = await parseSigned(cookie[0], env.COOKIE_SECRET, '__Host-state')
    const location = res.headers.get('Location')
    const redirectTo = new URL(location ?? '')

    expect(redirectTo.href).match(/^https:\/\/todoist\.com\/oauth\/authorize/)
    expect(redirectTo.searchParams.get('client_id')).toBe(env.TODOIST_CLIENT_ID)
    expect(redirectTo.searchParams.get('scope')).toBe('data:read')
    expect(redirectTo.searchParams.get('state')).toBe(state['__Host-state'])
  })

  it('`GET /callback` returns ok response on valid request', async () => {
    const code = 'this-is-test-code'
    const state = 'this-is-test-state'

    fetchMock
      .get('https://todoist.com')
      .intercept({
        method: 'POST',
        path: '/oauth/access_token',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: env.TODOIST_CLIENT_ID,
          client_secret: env.TODOIST_CLIENT_SECRET,
          code,
          redirect_uri: new URL('/callback', 'http://localhost').href,
        }).toString(),
      })
      .reply(200, {
        access_token: 'success',
        token_type: 'Bearer',
      })

    const query = new URLSearchParams({
      code,
      state,
    })

    const serialized = await serializeSigned('__Host-state', state, env.COOKIE_SECRET, {
      path: '/',
      prefix: 'host',
      secure: true,
    })

    const res = await app.request(
      `/callback?${query.toString()}`,
      {
        method: 'GET',
        headers: {
          Cookie: `${serializedAuth}; ${serialized}`,
        },
      },
      env,
    )

    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('Token exchange success')
  })

  it('`GET /callback` returns error response on request without required query', async () => {
    const query = new URLSearchParams({
      code: 'hello',
    })

    const res = await app.request(
      `/callback?${query.toString()}`,
      {
        method: 'GET',
        headers: {
          Cookie: serializedAuth,
        },
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(400)
  })

  it('`GET /callback` returns error response on request with invalid state', async () => {
    const query = new URLSearchParams({
      code: 'this-is-test-code',
      state: 'this-is-test-state',
    })

    const serialized = await serializeSigned('__Host-state', 'invalid-state', env.COOKIE_SECRET, {
      path: '/',
      prefix: 'host',
      secure: true,
    })

    const res = await app.request(
      `/callback?${query.toString()}`,
      {
        method: 'GET',
        headers: {
          Cookie: `${serializedAuth}; ${serialized}`,
        },
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(400)
    expect(await res.text()).toBe('Got invalid state')
  })
})
