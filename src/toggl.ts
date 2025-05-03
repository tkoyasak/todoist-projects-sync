import { isErr, tryCatchIntoResultAsync, unwrapErr, unwrapOk } from 'option-t/plain_result'
import type { TodoistProjectPayload } from './todoist.ts'

interface TogglTrackProjectParams {
  active: boolean
  // client_id?: number
  // client_name?: string
  // color?: string
  // end_date?: string
  // external_reference?: string
  is_private?: boolean
  name?: string
  // start_date?: string
  // optional, premium feature: auto_estimates, billable, currency, estimated_hours, fixed_fee, rate, rate_change_mode, recurring, recurring_parameters, template, template_id
  // optional: client_id, client_name,
  // legacy: cid
}

interface TogglTrackProjectPayload {
  active: boolean
  actual_bours: number
  at: string
  auto_estimates: boolean
  billable: boolean
  cid: number
  client_id: number
  color: string
  created_at: string
  currency: string
  current_period?: {
    end_date: string
    start_date: string
  }
  estimated_hours: number
  foreign_id?: string
  id: number
  is_private: boolean
  name: string
  recurring: boolean
  recurring_parameters: string[] // NOTE: Toggl's API docs does not specify the type
  server_deleted_at: string
  template: boolean
  wid: number
  workspace_id: number
}

export const requestToToggl = async (payload: TodoistProjectPayload, env: Env) => {
  const { event_name, event_data } = payload

  const projectId = await env.KV.get(`todoist:project:${event_data.id}`)
  if (event_name !== 'project:added' && !projectId) {
    console.error('Error: the Toggl Track project id is missing in KV')
    return
  }

  const { method, endpoint, body } = ((): {
    method: RequestInit['method']
    endpoint: string
    body: TogglTrackProjectParams | null
  } => {
    switch (event_name) {
      case 'project:added':
        return {
          method: 'POST',
          endpoint: '',
          body: {
            active: true,
            is_private: true,
            name: event_data.name,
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
            name: event_data.name,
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

  const url = `https://api.track.toggl.com/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects${endpoint}`
  const encodedApiToken = btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)

  const result = await tryCatchIntoResultAsync(async () => {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Basic ${encodedApiToken}`,
        'Content-Type': 'application/json',
      },
      body: body === null ? null : JSON.stringify(body),
    })
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`)
    }
    return await response.json<TogglTrackProjectPayload>()
  })

  if (isErr(result)) {
    console.error(unwrapErr(result))
    return
  }

  const data = unwrapOk(result)
  switch (event_name) {
    case 'project:added':
      await env.KV.put(`todoist:project:${event_data.id}`, data.id.toString())
      break
    case 'project:deleted':
      await env.KV.delete(`todoist:project:${event_data.id}`)
      break
  }
}
