import { createFactory } from 'hono/factory'

type ContextEnv = {
  Bindings: Env
  Variables: {
    TodoistDeliveryId: string
  }
}

export const factory = createFactory<ContextEnv>()
