import { HTTPException } from 'hono/http-exception'
import { authentication } from './authentication.ts'
import { factory } from './factory.ts'
import { oauth } from './oauth.ts'
import { syncWithTogglTrackProject } from './toggl.ts'
import { webhooks } from './webhooks.ts'

const app = factory
  .createApp()
  .onError((e, c) => {
    const status = e instanceof HTTPException ? e.status : 500

    console.error({
      timestamp: new Date().toISOString(),
      error: {
        name: e.name,
        message: e.message,
        status,
        stack: e.stack,
      },
      request: {
        method: c.req.method,
        url: c.req.url,
      },
    })

    return c.text(e.message, status)
  })
  .route('/', authentication)
  .route('/', oauth)
  .route('/', webhooks(syncWithTogglTrackProject))

export default app
