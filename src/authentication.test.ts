import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { authentication } from './authentication.ts'

describe('Testing `authentication`', async () => {
  const app = authentication

  it('`GET /login` returns 200 and html content', async () => {
    const res = await app.request(
      '/login',
      {
        method: 'GET',
      },
      env,
    )

    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=UTF-8')
  })

  it('`POST /login` returns cookie and redirect response on valid request', async () => {
    const res = await app.request(
      '/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          username: 'shohei ohtani',
          password: 'decoy',
        }),
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/authorize')
    expect(res.headers.getSetCookie()[0]).toMatch(
      /^__Host-session=.*; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    )
  })

  it('`POST /login` returns 400 response on invalid request', async () => {
    const res = await app.request(
      '/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          username: 'john doe',
          password: 'who am i?',
        }),
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(400)
    expect(await res.text()).toBe('Invalid username or password')
    expect(res.headers.getSetCookie()).toHaveLength(0)
  })

  it('`POST /logout` returns deleted cookie and redirect response on valid request', async () => {
    const res = await app.request(
      '/logout',
      {
        method: 'POST',
      },
      env,
    )

    expect(res.ok).toBe(false)
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/login')
    expect(res.headers.getSetCookie()[0]).toMatch(
      /^__Host-session=.*; Max-Age=0; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    )
  })
})
