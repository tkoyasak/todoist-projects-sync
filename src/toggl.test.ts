import { env, fetchMock } from 'cloudflare:test'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { TodoistProjectPayload } from './todoist.ts'
import { requestToToggl } from './toggl.ts'

const encodedApiToken = btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)

const makeRequest = (method: string, endpoinst: string, body?: string) => ({
  method,
  path: `/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects${endpoinst}`,
  headers: {
    Authorization: `Basic ${encodedApiToken}`,
    'Content-Type': 'application/json',
  },
  body,
})

describe('requestToToggl', async () => {
  beforeAll(() => {
    // Enable outbound request mocking...
    fetchMock.activate()
    // ...and throw errors if an outbound request isn't mocked
    fetchMock.disableNetConnect()
  })

  // Ensure we matched every mock we defined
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
      .get('https://api.track.toggl.com')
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

    await requestToToggl(todoistPayload, env)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBe(togglId.toString())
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
      .get('https://api.track.toggl.com')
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
    await requestToToggl(todoistPayload, env)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBe(togglId.toString())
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
      .get('https://api.track.toggl.com')
      .intercept(makeRequest('DELETE', `/${togglId.toString()}`))
      .reply(200, {
        id: togglId,
      })

    await env.KV.put(`todoist:project:${todoistId}`, togglId.toString())
    await requestToToggl(todoistPayload, env)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBeNull()
  })
})
