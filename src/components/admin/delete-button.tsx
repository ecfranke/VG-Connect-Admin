"use client"

import { Trash2 } from "lucide-react"

import type { ActionResult } from "@/actions/catalog"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { useAction } from "./use-action"

export function DeleteButton({
  action,
  t,
  onDone,
  iconOnly = false,
}: {
  action: () => Promise<ActionResult>
  t: {
    delete: string
    cancel: string
    confirmDelete: string
    confirmDeleteBody: string
    deleted: string
    error: string
    inUse?: string
  }
  onDone?: () => void
  iconOnly?: boolean
}) {
  const { pending, execute } = useAction()

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={iconOnly ? "ghost" : "outline"}
          size={iconOnly ? "icon" : "default"}
          className="text-destructive hover:text-destructive"
          aria-label={t.delete}
          disabled={pending}
        >
          <Trash2 className="size-4" aria-hidden />
          {!iconOnly && <span className="ms-2">{t.delete}</span>}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t.confirmDelete}</AlertDialogTitle>
          <AlertDialogDescription>{t.confirmDeleteBody}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() =>
              execute(
                action,
                {
                  saved: t.deleted,
                  error: t.error,
                  errors: { in_use: t.inUse },
                },
                { onSuccess: onDone }
              )
            }
          >
            {t.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
