import * as v from 'valibot'

/**
 * The valibot schema for Toggl Track api request parameters related to its projects.
 *
 * @see https://engineering.toggl.com/docs/api/projects/
 */
export const apiParamsSchema = v.object({
  /**
   * Whether the project is active or archived.
   */
  active: v.boolean(),

  /**
   * Whether the project is private or not.
   */
  is_private: v.optional(v.boolean()),

  /**
   * Project name.
   */
  name: v.optional(v.string()),

  /**
   * Project color.
   */
  color: v.optional(v.pipe(v.string(), v.regex(/^#[0-9a-z]{6}$/))),
})

/**
 * Represents Toggl Track api request parameters related to its projects.
 *
 * @see https://engineering.toggl.com/docs/api/projects/
 */
export type ApiParams = v.InferOutput<typeof apiParamsSchema>

/**
 * The valibot schema for Toggl Track api request response related to its projects.
 *
 * @see https://engineering.toggl.com/docs/api/projects/
 */
export const apiResponseSchema = v.object({
  /**
   * Project ID.
   */
  id: v.number(),
})

/**
 * Represents Toggl Track api reqeust response related to its projects.
 *
 * @see https://engineering.toggl.com/docs/api/projects/
 */
export type ApiResponse = v.InferOutput<typeof apiResponseSchema>
