import crypto from 'node:crypto'
import { parseWithValibot } from '@conform-to/valibot'
import { conformValidator } from '@hono/conform-validator'
import { deleteCookie, setSignedCookie } from 'hono/cookie'
import { html } from 'hono/html'
import { HTTPException } from 'hono/http-exception'
import { sign } from 'hono/jwt'
import { object, string } from 'valibot'
import { factory } from './factory.ts'

/**
 * The endpoints for authenticating users.
 */
export const authentication = factory
  .createApp()

  .get(
    '/login',

    async (c) => {
      return c.html(html`
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Authentication Request</title>
            <style>
              body {
                font-family: sans-serif;
                margin: 40px;
              }

              form {
                max-width: 300px;
                width: 100%;
              }

              label {
                display: block;
                margin-top: 10px;
              }

              input {
                width: 100%;
                padding: 5px;
                margin-bottom: 10px;
                box-sizing: border-box;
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
            <form method="post" action="/login">
              <h2>Login</h2>

              <label for="username">Username</label>
              <input type="text" id="username" name="username" required>

              <label for="password">Password</label>
              <input type="password" id="password" name="password" required>

              <button type="submit">Login</button>
            </form>
          </body>
        </html>
      `)
    },
  )

  .post(
    '/login',

    conformValidator((formData) =>
      parseWithValibot(formData, {
        schema: object({
          username: string(),
          password: string(),
        }),
      }),
    ),

    async (c) => {
      const submission = c.req.valid('form')
      const derived = crypto
        .pbkdf2Sync(submission.value.password, submission.value.username, 600000, 32, 'sha256')
        .toString('base64')
      if (derived !== c.env.PASSWORD_HASH) {
        throw new HTTPException(400, { message: 'Invalid username or password' })
      }

      const now = Math.floor(Date.now() / 1000)
      const token = await sign(
        {
          exp: now + 60 * 10,
          iat: now,
        },
        c.env.JWT_SECRET,
      )

      await setSignedCookie(c, 'session', token, c.env.COOKIE_SECRET, {
        httpOnly: true,
        maxAge: 60 * 10,
        path: '/',
        prefix: 'host',
        sameSite: 'lax',
        secure: true,
      })
      return c.redirect('/authorize')
    },
  )

  .post(
    'logout',

    (c) => {
      deleteCookie(c, 'session', {
        httpOnly: true,
        path: '/',
        prefix: 'host',
        sameSite: 'lax',
        secure: true,
      })
      return c.redirect('/login')
    },
  )
