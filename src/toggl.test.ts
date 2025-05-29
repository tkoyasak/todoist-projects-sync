import { env, fetchMock } from 'cloudflare:test'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { syncWithTogglTrackProject } from './toggl.ts'
import type { todoist, toggl } from './types/index.ts'

const makeRequest = (
  method: RequestInit['method'],
  endpoinst: string,
  params?: toggl.ApiParams,
) => ({
  method,
  path: `/api/v9/workspaces/${env.TOGGL_TRACK_WORKSPACE_ID}/projects${endpoinst}`,
  headers: {
    Authorization: `Basic ${btoa(`${env.TOGGL_TRACK_API_TOKEN}:api_token`)}`,
    'Content-Type': 'application/json',
  },
  body: params ? JSON.stringify(params) : params,
})

describe('Testing `syncWithTogglTrackProject` with mocked fetch', async () => {
  beforeAll(() => {
    fetchMock.activate()
    fetchMock.disableNetConnect()
  })

  afterEach(() => fetchMock.assertNoPendingInterceptors())

  const mock = fetchMock.get('https://api.track.toggl.com')

  it('creates a new project and stores id in KV', async () => {
    const todoistId = 'todoist-project-123'
    const togglId = 12345

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:added',
      event_data: {
        id: todoistId,
        name: 'test-project-1',
        color: '#b8255f',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock
      .intercept(
        makeRequest('POST', '', {
          active: true,
          is_private: true,
          name: todoistPayload.event_data.name,
          color: todoistPayload.event_data.color,
        }),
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

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:updated',
      event_data: {
        id: todoistId,
        name: 'test-project-2',
        color: '#14aaf5',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock
      .intercept(
        makeRequest('PUT', `/${togglId.toString()}`, {
          active: true,
          name: todoistPayload.event_data.name,
          color: todoistPayload.event_data.color,
        }),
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

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:deleted',
      event_data: {
        id: todoistId,
        name: 'test-project-3',
        color: '#6accbc',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock.intercept(makeRequest('DELETE', `/${togglId.toString()}`)).reply(200, {
      id: togglId,
    })

    await env.KV.put(`todoist:project:${todoistId}`, togglId.toString())
    const result = await syncWithTogglTrackProject(env, todoistPayload)

    expect(await env.KV.get(`todoist:project:${todoistId}`)).toBeNull()
    expect(result).toBe(true)
  })

  it('handles API error response', async () => {
    const todoistId = 'todoist-project-error'
    const togglId = 99999

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:added',
      event_data: {
        id: todoistId,
        name: 'test-project-error',
        color: '#b8255f',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock
      .intercept(
        makeRequest('POST', '', {
          active: true,
          is_private: true,
          name: todoistPayload.event_data.name,
          color: todoistPayload.event_data.color,
        }),
      )
      .reply(400, {
        error: 'Invalid project name',
      })

    const result = await syncWithTogglTrackProject(env, todoistPayload)
    expect(result).toBe(false)
  })

  it('handles network error', async () => {
    const todoistId = 'todoist-project-network-error'
    const togglId = 88888

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:added',
      event_data: {
        id: todoistId,
        name: 'test-project-network-error',
        color: '#b8255f',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock
      .intercept(
        makeRequest('POST', '', {
          active: true,
          is_private: true,
          name: todoistPayload.event_data.name,
          color: todoistPayload.event_data.color,
        }),
      )
      .replyWithError(new Error('Network error'))

    const result = await syncWithTogglTrackProject(env, todoistPayload)
    expect(result).toBe(false)
  })

  it('handles invalid response format', async () => {
    const todoistId = 'todoist-project-invalid-response'
    const togglId = 77777

    const todoistPayload: todoist.WebhookPayload = {
      event_name: 'project:added',
      event_data: {
        id: todoistId,
        name: 'test-project-invalid-response',
        color: '#b8255f',
      },
      user_id: env.TODOIST_USER_ID,
    }

    mock
      .intercept(
        makeRequest('POST', '', {
          active: true,
          is_private: true,
          name: todoistPayload.event_data.name,
          color: todoistPayload.event_data.color,
        }),
      )
      .reply(200, {
        // Missing required 'id' field
        name: 'Invalid Response',
      })

    const result = await syncWithTogglTrackProject(env, todoistPayload)
    expect(result).toBe(false)
  })
})
