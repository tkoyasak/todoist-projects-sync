import { type InferOutput, number, object, parseAsync } from 'valibot'
import type { TodoistProjectPayload } from './webhooks.ts'

export const TOGGL_TRACK_API_URL = 'https://api.track.toggl.com'

type TogglTrackProjectParams = {
  active: boolean
  // color?: string
  is_private?: boolean
  name?: string
}

const togglTrackProjectResponseSchema = object({
  id: number(),
})

type TogglTrackProjectResponse = InferOutput<typeof togglTrackProjectResponseSchema>

class TogglTrackProjectApi {
  private readonly url: string
  private readonly method: RequestInit['method']
  private readonly authToken: string
  private readonly body: RequestInit['body']

  constructor(env: Env, projectId: string, payload: TodoistProjectPayload) {
    const meta = ((): {
      method: RequestInit['method']
      endpoint: string
      body: TogglTrackProjectParams | null
    } => {
      switch (payload.event_name) {
        case 'project:added':
          return {
            method: 'POST',
            endpoint: '',
            body: {
              active: true,
              is_private: true,
              name: payload.event_data.name,
            },
          }
        case 'project:deleted':
          return {
            method: 'DELETE',
            endpoint: `/${projectId}`,
            body: null,
          }
        case 'project:updated':
          return {
            method: 'PUT',
            endpoint: `/${projectId}`,
            body: {
              active: true,
              name: payload.event_data.name,
            },
          }
        case 'project:archived':
          return {
            method: 'PUT',
            endpoint: `/${projectId}`,
            body: {
              active: false,
            },
          }
        case 'project:unarchived':
          return {
            method: 'PUT',
            endpoint: `/${projectId}`,
            body: {
              active: true,
            },
          }
      }
    })()

    this.url = `${TOGGL_TRACK_API_URL}/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects${meta.endpoint}`
    this.method = meta.method
    this.authToken = btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)
    this.body = meta.body === null ? null : JSON.stringify(meta.body)
  }

  async request(): Promise<TogglTrackProjectResponse> {
    const response = await fetch(this.url, {
      method: this.method,
      headers: {
        Authorization: `Basic ${this.authToken}`,
        'Content-Type': 'application/json',
      },
      body: this.body,
    })

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`)
    }

    const data = await response.json()
    const output = await parseAsync(togglTrackProjectResponseSchema, data)
    return output
  }
}

/**
 *
 * @param env
 * @param payload
 * @returns
 */
export const syncWithTogglTrackProject = async (env: Env, payload: TodoistProjectPayload) => {
  const projectId = await env.KV.get(`todoist:project:${payload.event_data.id}`)
  if (payload.event_name !== 'project:added' && projectId === null) {
    console.error('The Toggl Track project id is missing in KV')
    return false
  }

  try {
    const client = new TogglTrackProjectApi(env, projectId ?? '', payload)
    const output = await client.request()

    switch (payload.event_name) {
      case 'project:added':
        await env.KV.put(`todoist:project:${payload.event_data.id}`, `${output.id}`)
        break
      case 'project:deleted':
        await env.KV.delete(`todoist:project:${payload.event_data.id}`)
        break
    }
    return true
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Failed to execute `syncWithTogglTrackProject`'
    console.error(msg)
    return false
  }
}
