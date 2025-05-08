import crypto from 'node:crypto'
import { vValidator } from '@hono/valibot-validator'
import { HTTPException } from 'hono/http-exception'
import { type InferOutput, literal, object, string, union } from 'valibot'
import { factory } from './factory.ts'

/**
 * Todoist webhook request format related to project.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks/Request-Format
 */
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
    // color: string(),
    id: string(),
    name: string(),
  }),
})

export type TodoistProjectPayload = InferOutput<typeof todoistProjectPayloadSchema>

/**
 * The endpoint for receiving Todoist webhooks.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks
 *
 * @param callback
 * @returns
 */
export const webhooks = (
  callback: (env: Env, payload: TodoistProjectPayload) => Promise<unknown>,
) => {
  const app = factory
    .createApp()

    .post(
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
        const generated = crypto
          .createHmac('sha256', c.env.TODOIST_CLIENT_SECRET)
          .update(await c.req.text())
          .digest('base64')
        const header = c.req.valid('header')
        const expected = header['x-todoist-hmac-sha256']
        if (generated !== expected) {
          throw new HTTPException(401, { message: 'HMAC verification failed' })
        }

        const deliveryId = header['x-todoist-delivery-id']
        c.set('TodoistDeliveryId', deliveryId)

        await next()
      },

      vValidator('json', todoistProjectPayloadSchema),

      async (c) => {
        const payload = c.req.valid('json')
        if (payload.user_id !== c.env.TODOIST_USER_ID) {
          throw new HTTPException(403, { message: `Got unexpected user_id \`${payload.user_id}\`` })
        }

        c.executionCtx.waitUntil(callback(c.env, payload))

        return c.text('OK', 200)
      },
    )

  return app
}
