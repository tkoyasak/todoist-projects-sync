import { parseAsync } from 'valibot'
import { type todoist, toggl } from './types/index.ts'

/**
 *
 * @param env
 * @param payload
 * @returns
 */
export const syncWithTogglTrackProject = async (env: Env, payload: todoist.WebhookPayload) => {
  try {
    const client = new ApiClient(env)

    switch (payload.event_name) {
      case 'project:added':
        return await client.add(payload)
      case 'project:deleted':
        return await client.delete(payload)
      case 'project:updated':
      case 'project:archived':
      case 'project:unarchived':
        return await client.update(payload)
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed to execute `syncWithTogglTrackProject`'
    console.error(msg)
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
    const response = await this.request('', 'POST', {
      active: true,
      is_private: true,
      name: payload.event_data.name,
      color: payload.event_data.color,
    })
    console.log(response)

    await this.kv.put(`todoist:project:${payload.event_data.id}`, `${response.id}`)
    return true
  }

  async update(payload: todoist.WebhookPayload) {
    const todoistKey = `todoist:project:${payload.event_data.id}`
    const id = await this.kv.get(todoistKey)

    if (!id) {
      throw new Error()
    }

    await this.request(`/${id}`, 'PUT', {
      active: payload.event_name !== 'project:archived',
      name: payload.event_name === 'project:updated' ? payload.event_data.name : undefined,
      color: payload.event_name === 'project:updated' ? payload.event_data.color : undefined,
    })
    return true
  }

  async delete(payload: todoist.WebhookPayload) {
    const todoistKey = `todoist:project:${payload.event_data.id}`
    const id = await this.kv.get(todoistKey)

    if (!id) {
      throw new Error()
    }

    await this.request(`/${id}`, 'DELETE')
    await this.kv.delete(todoistKey)
    return true
  }

  private async request(
    endpoint: string,
    method: RequestInit['method'],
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
      throw new Error()
    }

    const data = await response.json()
    return await parseAsync(toggl.apiResponseSchema, data)
  }
}
