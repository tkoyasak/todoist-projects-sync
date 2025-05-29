import crypto from 'node:crypto'
import { vValidator } from '@hono/valibot-validator'
import { HTTPException } from 'hono/http-exception'
import { factory } from './factory.ts'
import { logger } from './logger.ts'
import { todoist } from './types/index.ts'

/**
 * The endpoint for receiving Todoist webhooks.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks
 */
export const webhooks = (
  callback: (env: Env, payload: todoist.WebhookPayload) => Promise<boolean>,
) => {
  const app = factory
    .createApp()

    .post(
      '/webhooks',

      async (c, next) => {
        logger.info('Received Todoist webhook', {
          headers: c.req.header(),
          body: await c.req.json(),
        })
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

        c.set('TodoistDeliveryId', header['x-todoist-delivery-id'])

        await next()
      },

      vValidator('json', todoist.webhookPayloadSchema),

      async (c) => {
        const payload = c.req.valid('json')

        if (payload.user_id !== c.env.TODOIST_USER_ID) {
          throw new HTTPException(403, { message: `Got unexpected user_id \`${payload.user_id}\`` })
        }

        const deliveryId = c.get('TodoistDeliveryId')
        const isDuplicate = await c.env.KV.get(`todoist:webhook:${deliveryId}`)
        if (isDuplicate) {
          return c.text('Duplicate delivery ID', 200)
        }

        const result = await callback(c.env, payload)
        if (!result) {
          throw new HTTPException(500, {
            message: 'Failed to execute callback',
            cause: 'toggl_sync_failed',
          })
        }

        await c.env.KV.put(`todoist:webhook:${deliveryId}`, 'delivered', {
          expirationTtl: 60 * 60 * 24,
        })

        return c.text('OK', 200)
      },
    )

  return app
}
