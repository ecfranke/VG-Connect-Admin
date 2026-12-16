"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  createAgency,
  saveAgencyPermissions,
  updateAgency,
} from "@/actions/agencies"
import { useForm } from "react-hook-form"
import { Plus } from "lucide-react"

import { Button, ButtonLoading } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Form } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { TextField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

type T = Record<string, string>

/** Super admin: a new agency together with its first admin account */
export function NewAgencyDialog({ t, lang }: { t: T; lang: string }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const form = useForm({
    defaultValues: {
      name: "",
      adminName: "",
      adminEmail: "",
      adminPassword: "",
    },
  })
  const { pending, execute } = useAction()
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) form.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 size-4" aria-hidden />
          {t.add}
        </Button>
      </DialogTrigger>
      <DialogContent mobileSheet className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.add}</DialogTitle>
          <DialogDescription>{t.addHint}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id="agency-form"
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit((v) =>
              execute(
                () => createAgency(v),
                {
                  saved: t.saved,
                  error: t.error,
                  errors: { duplicate: t.emailTaken },
                },
                {
                  form,
                  onSuccess: (r) => {
                    setOpen(false)
                    if (r.ok && r.id) router.push(`/${lang}/agencies/${r.id}`)
                  },
                }
              )
            )}
          >
            <TextField control={form.control} name="name" label={t.name} />
            <p className="border-t pt-4 text-sm font-medium">{t.firstAdmin}</p>
            <TextField
              control={form.control}
              name="adminName"
              label={t.adminName}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="adminEmail"
              label={t.adminEmail}
              type="email"
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="adminPassword"
              label={t.password}
              hint={t.passwordHint}
              type="password"
              autoComplete="new-password"
            />
          </form>
        </Form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t.cancel}
          </Button>
          <ButtonLoading form="agency-form" isLoading={pending}>
            {t.create}
          </ButtonLoading>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Super admin: name, and the switch that locks out the whole agency */
export function AgencyBasics({
  id,
  name: initialName,
  active,
  t,
}: {
  id: string
  name: string
  active: boolean
  t: T
}) {
  const [name, setName] = useState(initialName)
  const { pending, execute } = useAction()
  const msg = { saved: t.saved, error: t.error }
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="agency-name">{t.name}</Label>
        <div className="flex gap-2">
          <Input
            id="agency-name"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            variant="outline"
            disabled={pending || !name.trim() || name === initialName}
            onClick={() =>
              execute(() => updateAgency({ id, name, active }), msg)
            }
          >
            {t.save}
          </Button>
        </div>
      </div>
      <label className="flex items-start justify-between gap-4 rounded-lg border p-4">
        <span className="grid gap-1">
          <span className="text-sm font-medium">{t.active}</span>
          <span className="text-sm text-muted-foreground">{t.activeHint}</span>
        </span>
        <Switch
          checked={active}
          disabled={pending}
          onCheckedChange={(on) =>
            execute(
              () => updateAgency({ id, name: initialName, active: on }),
              msg
            )
          }
        />
      </label>
    </div>
  )
}

type Perms = {
  allCarriers: boolean
  carrierIds: string[]
  canSendLinks: boolean
  canSeeResultNumbers: boolean
  canUseOurMailer: boolean
}

/** Staff and super admins: what this agency may do */
export function AgencyPermissions({
  id,
  initial,
  carriers,
  t,
}: {
  id: string
  initial: Perms
  carriers: { id: string; name: string }[]
  t: T
}) {
  const [v, setV] = useState(initial)
  const { pending, execute } = useAction()
  const set = <K extends keyof Perms>(k: K, val: Perms[K]) =>
    setV((p) => ({ ...p, [k]: val }))
  const flags = [
    ["canSendLinks", t.canSendLinks, t.canSendLinksHint],
    ["canSeeResultNumbers", t.canSeeResultNumbers, t.canSeeResultNumbersHint],
    ["canUseOurMailer", t.canUseOurMailer, t.canUseOurMailerHint],
  ] as const
  const noCarrier = !v.allCarriers && v.carrierIds.length === 0

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">{t.carriers}</legend>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={v.allCarriers}
            onCheckedChange={(on) => set("allCarriers", on === true)}
          />
          {t.allCarriers}
        </label>
        {!v.allCarriers && (
          <div className="grid max-h-64 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-3">
            {carriers.map((c) => (
              <label
                key={c.id}
                className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-muted"
              >
                <Checkbox
                  checked={v.carrierIds.includes(c.id)}
                  onCheckedChange={(on) =>
                    set(
                      "carrierIds",
                      on === true
                        ? [...v.carrierIds, c.id]
                        : v.carrierIds.filter((x) => x !== c.id)
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        )}
        {noCarrier && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t.pickCarrier}
          </p>
        )}
      </fieldset>
      <div className="divide-y rounded-lg border">
        {flags.map(([key, label, hint]) => (
          <label
            key={key}
            className="flex items-start justify-between gap-4 p-4"
          >
            <span className="grid gap-1">
              <span className="text-sm font-medium">{label}</span>
              <span className="text-sm text-muted-foreground">{hint}</span>
            </span>
            <Switch checked={v[key]} onCheckedChange={(on) => set(key, on)} />
          </label>
        ))}
      </div>
      <div>
        <ButtonLoading
          isLoading={pending}
          disabled={noCarrier}
          onClick={() =>
            execute(() => saveAgencyPermissions({ id, ...v }), {
              saved: t.saved,
              error: t.error,
            })
          }
        >
          {t.savePermissions}
        </ButtonLoading>
      </div>
    </div>
  )
}
