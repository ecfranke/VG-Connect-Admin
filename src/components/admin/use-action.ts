"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { ActionResult } from "@/actions/catalog"
import type { FieldValues, Path, UseFormReturn } from "react-hook-form"

export type ActionMessages = {
  saved: string
  error: string
  errors?: Partial<Record<string, string>>
}

/**
 * Runs a server action, shows a toast, maps field errors back onto the form,
 * and refreshes the page data on success.
 */
export function useAction() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function execute<T extends FieldValues>(
    action: () => Promise<ActionResult>,
    msg: ActionMessages,
    opts?: { form?: UseFormReturn<T>; onSuccess?: (r: ActionResult) => void }
  ) {
    startTransition(async () => {
      const result = await action()
      if (result.ok) {
        toast.success(msg.saved)
        opts?.onSuccess?.(result)
        router.refresh()
        return
      }
      if (result.fields && opts?.form) {
        for (const [key, messages] of Object.entries(result.fields)) {
          opts.form.setError(key as Path<T>, { message: messages?.[0] })
        }
      }
      toast.error(msg.errors?.[result.error] ?? msg.error)
    })
  }

  return { pending, execute }
}
