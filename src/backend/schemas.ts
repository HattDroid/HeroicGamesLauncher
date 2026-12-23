import { z } from 'zod'
import path from 'path'

export const Path = z
  .string()
  .refine((val) => path.parse(val).root, 'Path is not valid')
  .brand('Path')
export type Path = z.infer<typeof Path>
