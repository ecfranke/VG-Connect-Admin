"use client"

import { deleteInquiries } from "@/actions/inquiries"

import type { DeleteText } from "@/components/admin/bulk-delete"

import {
  DeleteOneButton,
  BulkDeleteBar as SharedBulkDeleteBar,
} from "@/components/admin/bulk-delete"

export type { DeleteText }
export {
  SelectAll,
  SelectRow,
  SelectionProvider,
} from "@/components/admin/bulk-delete"

/** Detail page: delete this one order, then go back to the list */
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
  return (
    <DeleteOneButton
      id={id}
      title={t.confirmOne.replace("{ref}", reference)}
      t={t}
      action={deleteInquiries}
      after={listHref}
    />
  )
}

/** Order list: delete the ticked orders */
export function BulkDeleteBar({ t }: { t: DeleteText }) {
  return <SharedBulkDeleteBar t={t} action={deleteInquiries} />
}
