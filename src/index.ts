import { authentication } from './authentication.ts'
import { factory } from './factory.ts'
import { oauth } from './oauth.ts'
import { syncWithTogglTrackProject } from './toggl.ts'
import { webhooks } from './webhooks.ts'

const app = factory
  .createApp()
  .route('/', authentication)
  .route('/', oauth)
  .route('/', webhooks(syncWithTogglTrackProject))

export default app
