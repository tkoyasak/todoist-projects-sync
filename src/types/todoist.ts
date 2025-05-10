import * as v from 'valibot'

/**
 *  Color keys represented in Todoist.
 *
 * @see https://developer.todoist.com/api/v1#tag/Colors
 */
const colors = [
  'berry_red',
  'red',
  'orange',
  'yellow',
  'olive_green',
  'lime_green',
  'green',
  'mint_green',
  'turquoise',
  'sky_blue',
  'light_blue',
  'blue',
  'grape',
  'violet',
  'lavender',
  'magenta',
  'salmon',
  'charcoal',
  'gray',
  'taupe',
] as const

/**
 * Correspondence map between color key and hexadecimal code.
 *
 * @see https://developer.todoist.com/api/v1#tag/Colors
 */
const colormap = {
  berry_red: '#b8255f',
  red: '#db4035',
  orange: '#ff9933',
  yellow: '#fad000',
  olive_green: '#afb83b',
  lime_green: '#7ecc49',
  green: '#299438',
  mint_green: '#6accbc',
  turquoise: '#158fad',
  sky_blue: '#14aaf5',
  light_blue: '#96c3eb',
  blue: '#4073ff',
  grape: '#884dff',
  violet: '#af38eb',
  lavender: '#eb96eb',
  magenta: '#e05194',
  salmon: '#ff8d85',
  charcoal: '#808080',
  gray: '#b8b8b8',
  taupe: '#ccac93',
} as const satisfies { [key in (typeof colors)[number]]: `#${string}` }

/**
 * The valibot schema for Todoist webhook header format.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks/Request-Format
 */
export const webhookHeaderSchema = v.object({
  /**
   * Each webhook event notification request contains a JSON object.
   */
  'content-type': v.literal('application/json'),

  /**
   * Set to 'Todoist-Webhooks'.
   */
  'user-agent': v.literal('Todoist-Webhooks'),

  /**
   * To verify each webhook request was indeed sent by Todoist, an X-Todoist-Hmac-SHA256 header is
   * included; it is a SHA256 Hmac generated using your client_secret as the encryption key and the
   * whole request payload as the message to be encrypted. The resulting Hmac would be encoded in a
   * base64 string.
   */
  'x-todoist-hmac-sha256': v.string(),

  /**
   * Each webhook event notification has a unique X-Todoist-Delivery-ID. When a notification
   * request failed to be delivered to your endpoint, the request would be re-delivered with the
   * same X-Todoist-Delivery-ID.
   */
  'x-todoist-delivery-id': v.string(),
})

/**
 * Representes Todoist webhook header format.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks/Request-Format
 */
export type WebhookHeader = v.InferOutput<typeof webhookHeaderSchema>

/**
 * The valibot schema for Todoist webhook payload format related to its project.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks/Request-Format
 */
export const webhookPayloadSchema = v.object({
  /**
   * The ID of the user that is the destination for the event.
   */
  user_id: v.string(),

  /**
   * The event name for the webhook.
   *
   * @see https://developer.todoist.com/api/v1#tag/Webhooks/Configuration
   */
  event_name: v.union([
    v.literal('project:added'),
    v.literal('project:updated'),
    v.literal('project:deleted'),
    v.literal('project:archived'),
    v.literal('project:unarchived'),
  ]),

  /**
   * An object representing the modified entity that triggered the event related to projects.
   *
   * @see https://developer.todoist.com/api/v1#tag/Sync/Projects
   */
  event_data: v.object({
    /**
     * The ID of the project.
     */
    id: v.string(),

    /**
     * The name of the project.
     */
    name: v.string(),

    /**
     * The color of the project icon.
     */
    color: v.pipe(
      v.union(colors.map((key) => v.literal(key))),
      v.transform((key) => colormap[key]),
    ),
  }),
})

/**
 * Representes Todoist webhook payload format related to its projects.
 *
 * @see https://developer.todoist.com/api/v1#tag/Webhooks/Request-Format
 */
export type WebhookPayload = v.InferOutput<typeof webhookPayloadSchema>

/**
 * The valibot schema for the response for OAuth flow post request.
 * The webhook for a specific user is activated when that user completes the OAuth flow of the app
 * that declares the webhook.
 *
 * @see https://developer.todoist.com/api/v1#tag/Authorization/OAuth
 */
export const oauthResponseSchema = v.union([
  v.object({
    access_toekn: v.string(),
    token_type: v.literal('Bearer'),
  }),
  v.object({
    error: v.string(),
  }),
])

/**
 * Representes the response for OAath flow post request.
 *
 * @see https://developer.todoist.com/api/v1#tag/Authorization/OAuth
 */
export type OAuthResponse = v.InferOutput<typeof oauthResponseSchema>
