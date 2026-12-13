"use client"

import { useState } from "react"
import {
  addInquiryNote,
  assignInquiry,
  updateInquiryStatus,
} from "@/actions/inquiries"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/admin/use-action"

const STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "WON",
  "LOST",
  "SPAM",
] as const

export function InquiryControls({
  id,
  status,
  assignedToId,
  staff,
  t,
}: {
  id: string
  status: string
  assignedToId: string | null
  staff: { id: string; name: string }[]
  t: {
    status: string
    assignedTo: string
    unassigned: string
    statuses: Record<string, string>
    saved: string
    error: string
  }
}) {
  const { pending, execute } = useAction()
  const msg = { saved: t.saved, error: t.error }

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="inq-status">{t.status}</Label>
        <Select
          defaultValue={status}
          disabled={pending}
          onValueChange={(value) =>
            execute(() => updateInquiryStatus({ id, status: value }), msg)
          }
        >
          <SelectTrigger id="inq-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t.statuses[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="inq-assign">{t.assignedTo}</Label>
        <Select
          defaultValue={assignedToId ?? "none"}
          disabled={pending}
          onValueChange={(value) =>
            execute(() => assignInquiry({ id, assignedToId: value }), msg)
          }
        >
          <SelectTrigger id="inq-assign">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{t.unassigned}</SelectItem>
            {staff.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

export function NoteForm({
  inquiryId,
  t,
}: {
  inquiryId: string
  t: { addNote: string; placeholder: string; saved: string; error: string }
}) {
  const [body, setBody] = useState("")
  const { pending, execute } = useAction()

  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!body.trim()) return
        execute(
          () => addInquiryNote({ inquiryId, body }),
          { saved: t.saved, error: t.error },
          { onSuccess: () => setBody("") }
        )
      }}
    >
      <Label htmlFor="note" className="sr-only">
        {t.addNote}
      </Label>
      <Textarea
        id="note"
        rows={3}
        maxLength={2000}
        value={body}
        placeholder={t.placeholder}
        onChange={(e) => setBody(e.target.value)}
      />
      <div>
        <Button type="submit" disabled={pending || !body.trim()}>
          {t.addNote}
        </Button>
      </div>
    </form>
  )
}
