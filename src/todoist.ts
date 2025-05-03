import crypto from 'node:crypto'
import { vValidator } from '@hono/valibot-validator'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { type InferInput, literal, object, string, union } from 'valibot'

const todoistHeaderSchema = object({
  'user-agent': literal('Todoist-Webhooks'),
  'x-todoist-hmac-sha256': string(),
  'x-todoist-delivery-id': string(),
})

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

  app.post(
    '/webhooks/todoist',

    async (c, next) => {
      console.log('Todoist Webhook Payload', await c.req.json())
      await next()
    },

    vValidator('header', todoistHeaderSchema),

    async (c, next) => {
      const headers = c.req.valid('header')

      const generated = crypto
        .createHmac('sha256', c.env.TODOIST_CLIENT_SECRET)
        .update(await c.req.text())
        .digest('base64')
      const expected = headers['x-todoist-hmac-sha256']
      if (generated !== expected) {
        console.error("HMAC verification failed. Expected signatures didn't match.")
        throw new HTTPException(401)
      }

      const deliveryId = headers['x-todoist-delivery-id']
      c.set('TodoistDeliveryId', deliveryId)

      await next()
    },

    vValidator('json', todoistProjectPayloadSchema),

    async (c) => {
      const payload = c.req.valid('json')
      if (payload.user_id !== c.env.TODOIST_USER_ID) {
        console.error(`Got unexpected user_id \`${payload.user_id}\`. Request is forbidden.`)
        throw new HTTPException(403)
      }

      c.executionCtx.waitUntil(requestToToggl(payload, c.env))

      return c.body(null, 200)
    },
  )

  return app
}
