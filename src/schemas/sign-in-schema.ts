import { z } from "zod"

export const SignInSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
})
