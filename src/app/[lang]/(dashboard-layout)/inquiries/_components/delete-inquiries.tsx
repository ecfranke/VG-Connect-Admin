"use client"

import { createContext, useContext, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { deleteInquiries } from "@/actions/inquiries"
import { toast } from "sonner"
import { Trash2 } from "lucide-react"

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
import { Checkbox } from "@/components/ui/checkbox"

export type DeleteText = {
  delete: string
  deleteSelected: string
  selected: string
  selectAll: string
  selectRow: string
  confirmOne: string
  confirmMany: string
  body: string
  cancel: string
  deleted: string
  error: string
}

/** Confirm, delete, toast. Calls onDone after success. */
function useDelete(t: DeleteText, onDone: () => void) {
  const [pending, start] = useTransition()
  const run = (ids: string[]) =>
    start(async () => {
      const r = await deleteInquiries(ids)
      if (!r.ok) return void toast.error(t.error)
      toast.success(t.deleted.replace("{n}", String(r.count ?? ids.length)))
      onDone()
    })
  return { pending, run }
}

function ConfirmDelete({
  title,
  t,
  pending,
  onConfirm,
  children,
}: {
  title: string
  t: DeleteText
  pending: boolean
  onConfirm: () => void
  children: React.ReactNode
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{t.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            disabled={pending}
            onClick={onConfirm}
          >
            {t.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Detail page: delete this one inquiry, then go back to the list */
export function DeleteInquiryButton({
  id,
  reference,
  listHref,
  t,
}: {
  id: string
  reference: string
  listHref: string
  t: DeleteText
}) {
  const router = useRouter()
  const { pending, run } = useDelete(t, () => {
    router.push(listHref)
    router.refresh()
  })
  return (
    <ConfirmDelete
      title={t.confirmOne.replace("{ref}", reference)}
      t={t}
      pending={pending}
      onConfirm={() => run([id])}
    >
      <Button
        variant="ghost"
        className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
        disabled={pending}
      >
        <Trash2 className="me-2 size-4" aria-hidden />
        {t.delete}
      </Button>
    </ConfirmDelete>
  )
}

/* ── List page: tick rows, then delete them together ─────────────────── */

const Selection = createContext<{
  selected: Set<string>
  toggle: (id: string, on: boolean) => void
  setAll: (ids: string[], on: boolean) => void
  clear: () => void
} | null>(null)

export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })
  const setAll = (ids: string[], on: boolean) =>
    setSelected(on ? new Set(ids) : new Set())
  return (
    <Selection.Provider
      value={{ selected, toggle, setAll, clear: () => setSelected(new Set()) }}
    >
      {children}
    </Selection.Provider>
  )
}

function useSelection() {
  const s = useContext(Selection)
  if (!s) throw new Error("SelectionProvider missing")
  return s
}

export function SelectAll({ ids, label }: { ids: string[]; label: string }) {
  const { selected, setAll } = useSelection()
  const all = ids.length > 0 && ids.every((id) => selected.has(id))
  const some = !all && ids.some((id) => selected.has(id))
  return (
    <Checkbox
      className="hit-area"
      aria-label={label}
      checked={all ? true : some ? "indeterminate" : false}
      onCheckedChange={(v) => setAll(ids, v === true)}
    />
  )
}

/** Sits above the row's full-size link, so ticking doesn't open the inquiry */
export function SelectRow({ id, label }: { id: string; label: string }) {
  const { selected, toggle } = useSelection()
  return (
    <span className="relative z-10 inline-flex">
      <Checkbox
        className="hit-area"
        aria-label={label}
        checked={selected.has(id)}
        onCheckedChange={(v) => toggle(id, v === true)}
      />
    </span>
  )
}

export function BulkDeleteBar({ t }: { t: DeleteText }) {
  const { selected, clear } = useSelection()
  const router = useRouter()
  const { pending, run } = useDelete(t, () => {
    clear()
    router.refresh()
  })
  if (selected.size === 0) return null
  const n = String(selected.size)
  return (
    <div
      role="region"
      aria-label={t.deleteSelected}
      className="flex items-center justify-between gap-3 border-b bg-muted/50 px-6 py-2.5 text-sm max-md:hidden"
    >
      <span className="tabular-nums">{t.selected.replace("{n}", n)}</span>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={clear} disabled={pending}>
          {t.cancel}
        </Button>
        <ConfirmDelete
          title={t.confirmMany.replace("{n}", n)}
          t={t}
          pending={pending}
          onConfirm={() => run([...selected])}
        >
          <Button variant="destructive" size="sm" disabled={pending}>
            <Trash2 className="me-1.5 size-4" aria-hidden />
            {t.deleteSelected}
          </Button>
        </ConfirmDelete>
      </div>
    </div>
  )
}
