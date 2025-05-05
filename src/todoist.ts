import crypto from 'node:crypto'
import { vValidator } from '@hono/valibot-validator'
import { Hono } from 'hono'
import { getSignedCookie, setSignedCookie } from 'hono/cookie'
import { type InferInput, literal, object, string, union } from 'valibot'
import { randomState } from './utils.ts'

type TodoistOauthTokenResponse =
  | {
      access_token: string
      token_type: 'Bearer'
    }
  | {
      error: string
    }

const todoistProjectPayloadSchema = object({
  user_id: string(),
  event_name: union([
    literal('project:added'),
    literal('project:updated'),
    literal('project:deleted'),
    literal('project:archived'),
    literal('project:unarchived'),
  ]),
  event_data: object({
    id: string(),
    name: string(),
  }),
})

export type TodoistProjectPayload = InferInput<typeof todoistProjectPayloadSchema>

export const createApp = (
  requestToToggl: (payload: TodoistProjectPayload, env: Env) => Promise<void>,
) => {
  const app = new Hono<{
    Bindings: Env
    Variables: {
      TodoistDeliveryId: string
    }
  }>()

  /**
   * OAuth Authorization Endpoint
   */
  app.get('/authorize', async (c) => {
    const authorizationEndpoint = new URL('https://todoist.com/oauth/authorize')
    const scope = 'data:read'
    const state = randomState()
    authorizationEndpoint.searchParams.set('client_id', c.env.TODOIST_CLIENT_ID)
    authorizationEndpoint.searchParams.set('scope', scope)
    authorizationEndpoint.searchParams.set('state', state)
    await setSignedCookie(c, 'state', state, c.env.TODOIST_OAUTH_COOKIE_SECRET, {
      httpOnly: true,
      maxAge: 60 * 5,
      path: '/',
      prefix: 'host',
      sameSite: 'strict',
      secure: true,
    })
    return c.redirect(authorizationEndpoint)
  })

  /**
   * OAuth Callback Endpoint
   */
  app.get(
    '/callback',
    vValidator(
      'query',
      object({
        code: string(),
        state: string(),
      }),
    ),
    async (c) => {
      const query = c.req.valid('query')
      const stateInCookie = await getSignedCookie(
        c,
        c.env.TODOIST_OAUTH_COOKIE_SECRET,
        'state',
        'host',
      )
      if (query.state !== stateInCookie) {
        return c.text('Invalid state', 400)
      }
      const response = await fetch('https://todoist.com/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: c.env.TODOIST_CLIENT_ID,
          client_secret: c.env.TODOIST_CLIENT_SECRET,
          code: query.code,
          redirect_uri: new URL('/callback', c.req.url).href,
        }),
      })
      if (!response.ok) {
        const errorText = await response.text()
        return c.text(`Failed to fetch access token: ${response.status} ${errorText}`, 500)
      }
      const data = await response.json<TodoistOauthTokenResponse>()
      if ('error' in data) {
        return c.text(`Todoist API error: ${data.error}`, 500)
      }
      if (!data.access_token) {
        return c.text('Missing access token', 400)
      }
      return c.text('Success', 200)
    },
  )

  /**
   * Endpoint Receiving Todoist Webhooks
   */
  app.post(
    '/webhooks',
    async (c, next) => {
      console.log('Todoist Webhook Payload', await c.req.json())
      await next()
    },
    vValidator(
      'header',
      object({
        'content-type': literal('application/json'),
        'user-agent': literal('Todoist-Webhooks'),
        'x-todoist-hmac-sha256': string(),
        'x-todoist-delivery-id': string(),
      }),
    ),
    async (c, next) => {
      const header = c.req.valid('header')
      const generated = crypto
        .createHmac('sha256', c.env.TODOIST_CLIENT_SECRET)
        .update(await c.req.text())
        .digest('base64')
      const expected = header['x-todoist-hmac-sha256']
      if (generated !== expected) {
        return c.text('HMAC verification failed', 401)
      }
      const deliveryId = header['x-todoist-delivery-id']
      c.set('TodoistDeliveryId', deliveryId)
      await next()
    },
    vValidator('json', todoistProjectPayloadSchema),
    async (c) => {
      const payload = c.req.valid('json')
      if (payload.user_id !== c.env.TODOIST_USER_ID) {
        return c.text(`Got unexpected user_id \`${payload.user_id}\``, 403)
      }
      c.executionCtx.waitUntil(requestToToggl(payload, c.env))
      return c.text('Success', 200)
    },
  )

  return app
}
