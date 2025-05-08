import { env, fetchMock } from 'cloudflare:test'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { TOGGL_TRACK_API_URL, syncWithTogglTrackProject } from './toggl.ts'
import type { TodoistProjectPayload } from './webhooks.ts'

const makeRequest = (method: RequestInit['method'], endpoinst: string, body?: string) => ({
  method,
  path: `/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects${endpoinst}`,
  headers: {
    Authorization: `Basic ${btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)}`,
    'Content-Type': 'application/json',
  },
  body,
})

describe('Testing `syncWithTogglTrackProject` with mocked fetch', async () => {
  beforeAll(() => {
    fetchMock.activate()
    fetchMock.disableNetConnect()
  })

  afterEach(() => fetchMock.assertNoPendingInterceptors())

  it('creates a new project and stores id in KV', async () => {
    const todoistId = 'todoist-project-123'
    const togglId = 12345

    const todoistPayload: TodoistProjectPayload = {
      event_name: 'project:added',
      event_data: {
        id: todoistId,
        name: 'test-project-1',
      },
      user_id: env.TODOIST_USER_ID,
    }

    fetchMock
      .get(TOGGL_TRACK_API_URL)
      .intercept(
        makeRequest(
          'POST',
          '',
          JSON.stringify({
            active: true,
            is_private: true,
            name: todoistPayload.event_data.name,
          }),
        ),
      )
      .reply(200, {
        id: togglId,
      })

    const result = await syncWithTogglTrackProject(env, todoistPayload)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBe(togglId.toString())
    expect(result).toBe(true)
  })

  it("updates the project name on Toggl and doesn't touch KV", async () => {
    const todoistId = 'todoist-project-456'
    const togglId = 78901

    const todoistPayload: TodoistProjectPayload = {
      event_name: 'project:updated',
      event_data: {
        id: todoistId,
        name: 'test-project-2',
      },
      user_id: env.TODOIST_USER_ID,
    }

    fetchMock
      .get(TOGGL_TRACK_API_URL)
      .intercept(
        makeRequest(
          'PUT',
          `/${togglId.toString()}`,
          JSON.stringify({
            active: true,
            name: todoistPayload.event_data.name,
          }),
        ),
      )
      .reply(200, {
        id: togglId,
      })

    await env.KV.put(`todoist:project:${todoistId}`, togglId.toString())
    const result = await syncWithTogglTrackProject(env, todoistPayload)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBe(togglId.toString())
    expect(result).toBe(true)
  })

  it('deletes the project on Toggl and removes it from KV', async () => {
    const todoistId = 'todoist-project-789'
    const togglId = 34567

    const todoistPayload: TodoistProjectPayload = {
      event_name: 'project:deleted',
      event_data: {
        id: todoistId,
        name: 'test-project-3',
      },
      user_id: env.TODOIST_USER_ID,
    }

    fetchMock
      .get(TOGGL_TRACK_API_URL)
      .intercept(makeRequest('DELETE', `/${togglId.toString()}`))
      .reply(200, {
        id: togglId,
      })

    await env.KV.put(`todoist:project:${todoistId}`, togglId.toString())
    const result = await syncWithTogglTrackProject(env, todoistPayload)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBeNull()
    expect(result).toBe(true)
  })
})
