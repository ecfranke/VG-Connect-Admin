"use client"

import { useState } from "react"
import Link from "next/link"
import {
  dispatchOrder,
  recallOrder,
  recordResult,
  returnOrder,
  startProcessing,
  updateInquiryStatus,
} from "@/actions/inquiries"
import { CircleAlert, CircleCheck, CircleX } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/admin/use-action"

export type OrderFlowText = Record<string, string> & {
  saved: string
  error: string
  stale: string
}

type Props = {
  id: string
  status: string
  /** What this person may do here */
  canDispatch: boolean
  canProcess: boolean
  canManage: boolean
  canReopenClosed: boolean
  /** Placed this order (or our staff for a direct order): may fill in again */
  replaceHref: string | null
  carriers: { id: string; name: string }[]
  defaultCarrierId: string | null
  dispatchedTo: string | null
  returnReason: string | null
  result: {
    phone: string | null
    account: string | null
    note: string | null
    at: string | null
    processor: string | null
  }
  showNumbers: boolean
  t: OrderFlowText
}

/** The order's progress and the next step for whoever is looking at it */
export function OrderFlow(p: Props) {
  const { t } = p
  const { pending, execute } = useAction()
  const msg = { saved: t.saved, error: t.error, errors: { stale: t.stale } }
  const [carrierId, setCarrierId] = useState(p.defaultCarrierId ?? "")
  const [outcome, setOutcome] = useState<"SUCCEEDED" | "FAILED">("SUCCEEDED")
  const [phone, setPhone] = useState("")
  const [account, setAccount] = useState("")
  const [note, setNote] = useState("")
  const [reason, setReason] = useState("")
  const [mode, setMode] = useState<"result" | "return">("result")

  const s = p.status
  const open = s === "DISPATCHED" || s === "PROCESSING"
  const closed = s === "SUCCEEDED" || s === "FAILED"
  const blocks: React.ReactNode[] = []

  // Where things stand, in one line
  const where =
    s === "NEW"
      ? t.waiting
      : s === "DISPATCHED"
        ? `${t.dispatched.replace("{carrier}", p.dispatchedTo ?? "—")} · ${t.waitingProcessor}`
        : s === "PROCESSING"
          ? `${t.dispatched.replace("{carrier}", p.dispatchedTo ?? "—")} · ${t.processing}`
          : null
  if (where)
    blocks.push(
      <p key="where" className="text-sm text-muted-foreground">
        {where}
      </p>
    )

  if (s === "RETURNED")
    blocks.push(
      <div
        key="ret"
        role="status"
        className="grid gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm dark:border-orange-900 dark:bg-orange-950"
      >
        <p className="flex items-center gap-2 font-medium">
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          {t.returned}
        </p>
        {p.returnReason && (
          <p className="whitespace-pre-wrap">{p.returnReason}</p>
        )}
        {p.replaceHref && (
          <>
            <p className="text-muted-foreground">{t.returnedPlacer}</p>
            <div>
              <Button asChild size="sm">
                <Link href={p.replaceHref}>{t.replace}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    )

  if (closed)
    blocks.push(
      <div key="res" className="grid gap-2 rounded-lg border p-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          {s === "SUCCEEDED" ? (
            <CircleCheck
              className="size-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden
            />
          ) : (
            <CircleX className="size-4 text-destructive" aria-hidden />
          )}
          {s === "SUCCEEDED" ? t.succeeded : t.failed}
          {p.dispatchedTo && (
            <span className="font-normal text-muted-foreground">
              · {p.dispatchedTo}
            </span>
          )}
        </p>
        {p.showNumbers ? (
          <dl className="grid gap-1.5">
            {p.result.phone && (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t.resultPhone}
                </dt>
                <dd className="font-mono tabular-nums">{p.result.phone}</dd>
              </div>
            )}
            {p.result.account && (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t.resultAccount}
                </dt>
                <dd className="font-mono tabular-nums break-all">
                  {p.result.account}
                </dd>
              </div>
            )}
          </dl>
        ) : (
          (p.result.phone || p.result.account) && (
            <p className="text-muted-foreground">{t.hiddenNumbers}</p>
          )
        )}
        {p.result.note && (
          <p className="whitespace-pre-wrap rounded-md bg-muted p-2">
            {p.result.note}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {[p.result.processor, p.result.at].filter(Boolean).join(" · ")}
        </p>
      </div>
    )

  // 管理公司员工: dispatch / recall
  if (p.canDispatch && (s === "NEW" || s === "RETURNED"))
    blocks.push(
      <div key="disp" className="grid gap-2">
        <Label htmlFor="disp-carrier">{t.dispatchTo}</Label>
        <Select value={carrierId} onValueChange={setCarrierId}>
          <SelectTrigger id="disp-carrier">
            <SelectValue placeholder={t.chooseCarrier} />
          </SelectTrigger>
          <SelectContent>
            {p.carriers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          disabled={pending || !carrierId}
          onClick={() =>
            execute(() => dispatchOrder({ id: p.id, carrierId }), msg)
          }
        >
          {t.dispatch}
        </Button>
      </div>
    )
  if (p.canDispatch && s === "DISPATCHED")
    blocks.push(
      <div key="recall" className="grid gap-1.5">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => execute(() => recallOrder({ id: p.id }), msg)}
        >
          {t.recall}
        </Button>
        <p className="text-xs text-muted-foreground">{t.recallHint}</p>
      </div>
    )

  // 订单处理员: start, result, return
  if (p.canProcess && s === "DISPATCHED")
    blocks.push(
      <Button
        key="start"
        disabled={pending}
        onClick={() => execute(() => startProcessing({ id: p.id }), msg)}
      >
        {t.start}
      </Button>
    )
  if (p.canProcess && open)
    blocks.push(
      <div key="proc" className="grid gap-3 border-t pt-4">
        <div
          role="tablist"
          aria-label={t.result}
          className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm"
        >
          {(["result", "return"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={
                mode === m
                  ? "rounded-md bg-background px-3 py-1.5 font-medium shadow-sm"
                  : "rounded-md px-3 py-1.5 text-muted-foreground"
              }
            >
              {m === "result" ? t.result : t.return}
            </button>
          ))}
        </div>
        {mode === "result" ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              execute(
                () => recordResult({ id: p.id, outcome, phone, account, note }),
                msg
              )
            }}
          >
            <RadioGroup
              value={outcome}
              onValueChange={(v) => setOutcome(v as typeof outcome)}
              aria-label={t.outcome}
              className="grid grid-cols-2 gap-2"
            >
              {(["SUCCEEDED", "FAILED"] as const).map((o) => (
                <label
                  key={o}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-[[data-state=checked]]:border-primary"
                >
                  <RadioGroupItem value={o} />
                  {o === "SUCCEEDED" ? t.succeeded : t.failed}
                </label>
              ))}
            </RadioGroup>
            {outcome === "SUCCEEDED" && (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="r-phone">{t.resultPhone}</Label>
                  <Input
                    id="r-phone"
                    inputMode="tel"
                    value={phone}
                    maxLength={40}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="r-account">{t.resultAccount}</Label>
                  <Input
                    id="r-account"
                    value={account}
                    maxLength={80}
                    onChange={(e) => setAccount(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="r-note">
                {outcome === "FAILED" ? t.failReason : t.resultNote}
              </Label>
              <Textarea
                id="r-note"
                rows={3}
                maxLength={2000}
                required={outcome === "FAILED"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              disabled={pending || (outcome === "FAILED" && !note.trim())}
            >
              {t.submitResult}
            </Button>
          </form>
        ) : (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              execute(() => returnOrder({ id: p.id, reason }), msg)
            }}
          >
            <p className="text-xs text-muted-foreground">{t.returnHint}</p>
            <div className="grid gap-1.5">
              <Label htmlFor="r-reason">{t.returnReason}</Label>
              <Textarea
                id="r-reason"
                rows={3}
                maxLength={2000}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={pending || !reason.trim()}
            >
              {t.submitReturn}
            </Button>
          </form>
        )}
      </div>
    )

  // Our side: cancel / spam before dispatch, reopen closed ones
  const manage: React.ReactNode[] = []
  if (p.canManage && (s === "NEW" || s === "RETURNED"))
    manage.push(
      <Button
        key="cancel"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          execute(
            () => updateInquiryStatus({ id: p.id, status: "CANCELLED" }),
            msg
          )
        }
      >
        {t.cancel}
      </Button>,
      <Button
        key="spam"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          execute(() => updateInquiryStatus({ id: p.id, status: "SPAM" }), msg)
        }
      >
        {t.spam}
      </Button>
    )
  if (
    p.canManage &&
    (s === "CANCELLED" || s === "SPAM" || (closed && p.canReopenClosed))
  )
    manage.push(
      <Button
        key="reopen"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          execute(() => updateInquiryStatus({ id: p.id, status: "NEW" }), msg)
        }
      >
        {t.reopen}
      </Button>
    )
  if (manage.length)
    blocks.push(
      <div key="manage" className="grid gap-2 border-t pt-4">
        <p className="text-xs text-muted-foreground">{t.ourActions}</p>
        <div className="flex flex-wrap gap-2">{manage}</div>
      </div>
    )

  if (blocks.length === 0)
    blocks.push(
      <p key="none" className="text-sm text-muted-foreground">
        {t.noActions}
      </p>
    )
  return <div className="grid gap-4">{blocks}</div>
}
