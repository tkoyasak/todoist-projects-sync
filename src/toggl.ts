import { parseAsync } from 'valibot'
import { type todoist, toggl } from './types/index.ts'

/**
 * Synchronizes project names, colors and statuses between Todoist and Toggl Track.
 *
 * @returns True if synchronization was successful.
 */
export const syncWithTogglTrackProject = async (env: Env, payload: todoist.WebhookPayload) => {
  try {
    const client = new ApiClient(env)

    switch (payload.event_name) {
      case 'project:added':
        await client.add(payload)
        break
      case 'project:deleted':
        await client.delete(payload)
        break
      case 'project:updated':
      case 'project:archived':
      case 'project:unarchived':
        await client.update(payload)
        break
    }
    return true
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed to execute `syncWithTogglTrackProject`'
    console.error({
      timestamp: new Date().toISOString(),
      event: payload.event_name,
      project_id: payload.event_data.id,
      error: msg,
      stack: e instanceof Error ? e.stack : undefined,
    })
    return false
  }
}

class ApiClient {
  private readonly url: string
  private readonly token: string
  private readonly kv: KVNamespace

  constructor(env: Env) {
    this.url = `https://api.track.toggl.com/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects`
    this.token = btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)
    this.kv = env.KV
  }

  async add(payload: todoist.WebhookPayload) {
    const response = await this.request('POST', '', {
      active: true,
      is_private: true,
      name: payload.event_data.name,
      color: payload.event_data.color,
    })

    await this.kv.put(this.todoistKey(payload.event_data.id), `${response.id}`)
  }

  async update(payload: todoist.WebhookPayload) {
    const todoistKey = this.todoistKey(payload.event_data.id)
    const id = await this.kv.get(todoistKey)

    if (!id) {
      throw new Error('Toggl Track project id not found')
    }

    await this.request('PUT', `/${id}`, {
      active: payload.event_name !== 'project:archived',
      name: payload.event_data.name,
      color: payload.event_data.color,
    })
  }

  async delete(payload: todoist.WebhookPayload) {
    const todoistKey = this.todoistKey(payload.event_data.id)
    const id = await this.kv.get(todoistKey)

    if (!id) {
      throw new Error('Toggl Track project id not found')
    }

    await this.request('DELETE', `/${id}`)
    await this.kv.delete(todoistKey)
  }

  private todoistKey(id: string) {
    return `todoist:project:${id}`
  }

  private async request(
    method: RequestInit['method'],
    endpoint: string,
    params?: toggl.ApiParams,
  ): Promise<toggl.ApiResponse> {
    const response = await fetch(`${this.url}${endpoint}`, {
      method,
      headers: {
        Authorization: `Basic ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: params ? JSON.stringify(params) : params,
    })

    if (!response.ok) {
      throw new Error(
        `Failed to request to Toggl Track: ${response.status} ${await response.text()}`,
      )
    }

    const data = await response.json()
    return await parseAsync(toggl.apiResponseSchema, data)
  }
}
