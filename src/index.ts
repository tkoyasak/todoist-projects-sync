import { createApp } from './todoist.ts'
import { requestToToggl } from './toggl.ts'

const app = createApp(requestToToggl)

export default app
