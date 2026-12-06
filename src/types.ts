import { z } from 'zod'
import { settings } from './settings.js'

export const booleanSchema = z
  .string()
  .toLowerCase()
  .transform((x) => x === 'true')
  .pipe(z.boolean())
  .optional()

const watchedDays = z.union([z.literal('all'), z.coerce.number()])

export const watchedSchema = z
  .preprocess((value) => String(value).split(':'), z.tuple([z.enum(['hide', 'before']), watchedDays]))
  .optional()

export type WatchedFilter = NonNullable<z.infer<typeof watchedSchema>>

const { pagination } = settings

export const paginationSchema = z.object({
  pageIndex: z.string().default('0').transform(Number),
  pageSize: z.string().default(pagination.pageSize.toString()).transform(Number),
})
