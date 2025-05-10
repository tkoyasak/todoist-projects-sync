import crypto from 'node:crypto'
import { vValidator } from '@hono/valibot-validator'
import { HTTPException } from 'hono/http-exception'
import { factory } from './factory.ts'
import { todoist } from './types/index.ts'

/**
 * The endpoint for receiving Todoist webhooks.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks
 *
 * @param callback
 * @returns
 */
export const webhooks = (
  callback: (env: Env, payload: todoist.WebhookPayload) => Promise<unknown>,
) => {
  const app = factory
    .createApp()

    .post(
      '/webhooks',

      async (c, next) => {
        console.log('Todoist Webhook Payload', await c.req.json())
        await next()
      },

      vValidator('header', todoist.webhookHeaderSchema),

      async (c, next) => {
        const header = c.req.valid('header')

        const generated = crypto
          .createHmac('sha256', c.env.TODOIST_CLIENT_SECRET)
          .update(await c.req.text())
          .digest('base64')
        const expected = header['x-todoist-hmac-sha256']
        if (generated !== expected) {
          throw new HTTPException(401, { message: 'HMAC verification failed' })
        }

        const deliveryId = header['x-todoist-delivery-id']
        c.set('TodoistDeliveryId', deliveryId)

        await next()
      },

      vValidator('json', todoist.webhookPayloadSchema),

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
