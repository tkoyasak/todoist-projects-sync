import { showRoutes } from 'hono/dev'
import { HTTPException } from 'hono/http-exception'
import { authentication } from './authentication.ts'
import { factory } from './factory.ts'
import { logger } from './logger.ts'
import { oauth } from './oauth.ts'
import { syncWithTogglTrackProject } from './toggl.ts'
import { webhooks } from './webhooks.ts'

const app = factory
  .createApp()
  .route('/', authentication)
  .route('/', oauth)
  .route('/', webhooks(syncWithTogglTrackProject))
  .onError(async (err, c) => {
    const error =
      err instanceof HTTPException
        ? err
        : new HTTPException(500, { message: 'Internal Server Error' })

    logger.error('Caught error in index route onError', err, {
      request: {
        path: c.req.path,
        method: c.req.method,
      },
    })

    return c.body(null, error.status)
  })

showRoutes(app)

export default app
