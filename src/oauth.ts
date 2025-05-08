import { vValidator } from '@hono/valibot-validator'
import { getSignedCookie, setSignedCookie } from 'hono/cookie'
import { html } from 'hono/html'
import { HTTPException } from 'hono/http-exception'
import { jwt } from 'hono/jwt'
import { literal, object, parseAsync, string, union } from 'valibot'
import { factory } from './factory.ts'

const randomState = () => {
  const buf = crypto.getRandomValues(new Uint8Array(32))
  const arr = []
  for (let i = 0, len = buf.length; i < len; i++) {
    arr.push(String.fromCharCode(buf[i]))
  }
  return btoa(arr.join('')).replace(
    /=|\/|\+/g,
    (m) =>
      ({
        '=': '',
        '/': '_',
        '+': '-',
      })[m] ?? m,
  )
}

const authTokenResponseSchema = union([
  object({
    access_token: string(),
    token_type: literal('Bearer'),
  }),
  object({
    error: string(),
  }),
])

/**
 * The endpoints for OAuth2 flow to activate Todoist webhooks.
 *
 * @see https://developer.todoist.com/api/v1#tag/Authorization/OAuth
 */
export const oauth = factory
  .createApp()

  .use(async (c, next) => {
    if (
      (c.req.path === '/authorize' && ['GET', 'POST'].includes(c.req.method)) ||
      (c.req.path === '/callback' && ['GET'].includes(c.req.method))
    ) {
      return jwt({
        secret: c.env.JWT_SECRET,
        cookie: {
          key: 'session',
          prefixOptions: 'host',
          secret: c.env.COOKIE_SECRET,
        },
      })(c, next)
    }
    await next()
  })

  .get(
    '/authorize',

    async (c) => {
      return c.html(html`
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Authorization Request</title>
            <style>
              body {
                font-family: sans-serif;
                margin: 40px;
              }

              form {
                max-width: 300px;
                width: 100%;
              }

              button {
                padding: 5px 10px;
                margin-top: 10px;
              }

              @media screen and (max-width: 480px) {
                body {
                  margin: 20px;
                }

                form {
                  max-width: 100%;
                }

                input, button {
                  padding: 8px;
                }
              }
            </style>
          </head>
          <body>
            <form method="post" action="/authorize">
              <h2>Authorize</h2>

              <button type="submit">Authorize</button>
            </form>
          </body>
        </html>
      `)
    },
  )

  .post(
    '/authorize',

    async (c) => {
      const state = randomState()

      const authorizationUrl = new URL('https://todoist.com/oauth/authorize')
      authorizationUrl.searchParams.set('client_id', c.env.TODOIST_CLIENT_ID)
      authorizationUrl.searchParams.set('scope', 'data:read')
      authorizationUrl.searchParams.set('state', state)

      await setSignedCookie(c, 'state', state, c.env.COOKIE_SECRET, {
        httpOnly: true,
        maxAge: 60 * 10,
        path: '/',
        prefix: 'host',
        sameSite: 'lax',
        secure: true,
      })
      return c.redirect(authorizationUrl.href)
    },
  )

  .get(
    '/callback',

    vValidator(
      'query',
      object({
        code: string(),
        state: string(),
      }),
    ),

    async (c) => {
      const query = c.req.valid('query')
      const stateCookie = await getSignedCookie(c, c.env.COOKIE_SECRET, 'state', 'host')
      if (query.state !== stateCookie) {
        throw new HTTPException(400, { message: 'Invalid state' })
      }

      const response = await fetch('https://todoist.com/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: c.env.TODOIST_CLIENT_ID,
          client_secret: c.env.TODOIST_CLIENT_SECRET,
          code: query.code,
          redirect_uri: new URL('/callback', c.req.url).href,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new HTTPException(500, {
          message: `Failed to fetch access token: ${response.status} ${errorText}`,
        })
      }

      const data = await response.json()
      const output = await parseAsync(authTokenResponseSchema, data)
      if ('error' in output) {
        throw new HTTPException(400, { message: `Oauth flow error: ${output.error}` })
      }

      return c.text('Successful token exchange', 200)
    },
  )
