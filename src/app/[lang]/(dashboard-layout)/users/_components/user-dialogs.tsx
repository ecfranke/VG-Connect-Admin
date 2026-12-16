"use client"

import { useState } from "react"
import { resetUserTwoFactor } from "@/actions/security"
import {
  createUser,
  resetUserPassword,
  setProcessorBrands,
  setUserActive,
} from "@/actions/users"
import { useForm } from "react-hook-form"
import { Ellipsis, KeyRound, Plus, ShieldOff, Tags } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { Role } from "@prisma/client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Form } from "@/components/ui/form"
import { SelectField, TextField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

type T = DictionaryType["users"] & {
  common: DictionaryType["common"]
  roles: Record<string, string>
}

type NewUser = {
  name: string
  email: string
  role: Role
  password: string
  agencyId?: string
  carrierIds: string[]
}

type Brand = { id: string; name: string }

/** Processor brands: a checkbox per carrier */
function BrandPicker({
  carriers,
  value,
  onChange,
  label,
  hint,
  error,
}: {
  carriers: Brand[]
  value: string[]
  onChange: (v: string[]) => void
  label: string
  hint: string
  error?: string
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-2">
        {carriers.map((c) => (
          <label
            key={c.id}
            className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 text-sm hover:bg-muted"
          >
            <Checkbox
              checked={value.includes(c.id)}
              onCheckedChange={(on) =>
                onChange(
                  on === true
                    ? [...value, c.id]
                    : value.filter((x) => x !== c.id)
                )
              }
            />
            {c.name}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/**
 * Add an account. `roles` = what this person may create here; `agencyId`
 * fixes the agency (agency pages); `carriers` lets processors get brands.
 */
export function AddUserDialog({
  t,
  roles = ["STAFF", "DISPATCHER", "PROCESSOR", "OWNER"],
  agencyId,
  carriers = [],
  title,
}: {
  t: T
  roles?: Role[]
  agencyId?: string
  carriers?: Brand[]
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const form = useForm<NewUser>({
    defaultValues: {
      name: "",
      email: "",
      role: roles[0],
      password: "",
      agencyId,
      carrierIds: [],
    },
  })
  const { pending, execute } = useAction()
  const role = form.watch("role")
  const brands = form.watch("carrierIds")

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
          {title ?? t.add}
        </Button>
      </DialogTrigger>
      <DialogContent mobileSheet className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title ?? t.add}</DialogTitle>
          <DialogDescription>{t.subtitle}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id="user-form"
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit((v) =>
              execute(
                () => createUser({ ...v, agencyId }),
                {
                  saved: t.common.saved,
                  error: t.common.error,
                  errors: { duplicate: t.emailTaken, no_brands: t.pickBrand },
                },
                { form, onSuccess: () => setOpen(false) }
              )
            )}
          >
            <TextField
              control={form.control}
              name="name"
              label={t.name}
              autoComplete="off"
            />
            <TextField
              control={form.control}
              name="email"
              label={t.email}
              type="email"
              autoComplete="off"
            />
            {roles.length > 1 && (
              <SelectField
                control={form.control}
                name="role"
                label={t.role}
                options={roles.map((r) => ({
                  value: r,
                  label: t.roles[r],
                }))}
              />
            )}
            {role === "PROCESSOR" && (
              <BrandPicker
                carriers={carriers}
                value={brands}
                onChange={(v) => form.setValue("carrierIds", v)}
                label={t.brands}
                hint={t.brandsHint}
                error={
                  form.formState.errors.carrierIds ? t.pickBrand : undefined
                }
              />
            )}
            <TextField
              control={form.control}
              name="password"
              label={t.password}
              hint={t.passwordHint}
              type="password"
              autoComplete="new-password"
            />
          </form>
        </Form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t.common.cancel}
          </Button>
          <ButtonLoading form="user-form" isLoading={pending}>
            {t.common.create}
          </ButtonLoading>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function UserRowActions({
  t,
  user,
  carriers,
}: {
  t: T
  user: {
    id: string
    name: string
    active: boolean
    has2fa: boolean
    /** Processors: their brands (shows the "Brands" action) */
    brandIds?: string[]
  }
  carriers?: Brand[]
}) {
  const [pwOpen, setPwOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [brandOpen, setBrandOpen] = useState(false)
  const [brandIds, setBrandIds] = useState(user.brandIds ?? [])
  const isProcessor = Boolean(user.brandIds && carriers)
  const [password, setPassword] = useState("")
  const { pending, execute } = useAction()
  const msg = { saved: t.common.saved, error: t.common.error }
  const toggleActive = () =>
    execute(() => setUserActive({ id: user.id, active: !user.active }), msg)

  return (
    <>
      {/* Wide screens: the actions as buttons, in fixed slots so they line
          up from row to row even when "Reset two-step" isn't shown */}
      <div className="grid grid-cols-[auto_auto_9rem_4.5rem] items-center justify-end gap-1 max-md:hidden">
        {isProcessor ? (
          <Button variant="ghost" size="sm" onClick={() => setBrandOpen(true)}>
            <Tags className="me-1.5 size-4" aria-hidden />
            {t.brands}
          </Button>
        ) : (
          <span aria-hidden />
        )}
        <Button variant="ghost" size="sm" onClick={() => setPwOpen(true)}>
          <KeyRound className="me-1.5 size-4" aria-hidden />
          {t.resetPassword}
        </Button>
        {user.has2fa ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => setResetOpen(true)}
          >
            <ShieldOff className="me-1.5 size-4" aria-hidden />
            {t.reset2fa}
          </Button>
        ) : (
          <span aria-hidden />
        )}
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          className={
            user.active ? "text-destructive hover:text-destructive" : undefined
          }
          onClick={toggleActive}
        >
          {user.active ? t.deactivate : t.activate}
        </Button>
      </div>

      {/* Phones: the same actions in a menu, so the row fits the screen */}
      <div className="flex justify-end md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${t.common.actions} · ${user.name}`}
            >
              <Ellipsis className="size-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {isProcessor && (
              <DropdownMenuItem onSelect={() => setBrandOpen(true)}>
                <Tags className="me-2 size-4" aria-hidden />
                {t.brands}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setPwOpen(true)}>
              <KeyRound className="me-2 size-4" aria-hidden />
              {t.resetPassword}
            </DropdownMenuItem>
            {user.has2fa && (
              <DropdownMenuItem onSelect={() => setResetOpen(true)}>
                <ShieldOff className="me-2 size-4" aria-hidden />
                {t.reset2fa}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={toggleActive}
              className={user.active ? "text-destructive" : undefined}
            >
              {user.active ? t.deactivate : t.activate}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog
        open={pwOpen}
        onOpenChange={(o) => {
          setPwOpen(o)
          setPassword("")
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t.resetPassword} · {user.name}
            </DialogTitle>
            <DialogDescription>{t.passwordHint}</DialogDescription>
          </DialogHeader>
          <form
            id={`pw-${user.id}`}
            onSubmit={(e) => {
              e.preventDefault()
              execute(() => resetUserPassword({ id: user.id, password }), msg, {
                onSuccess: () => setPwOpen(false),
              })
            }}
          >
            <label
              htmlFor={`pw-input-${user.id}`}
              className="text-sm font-medium"
            >
              {t.newPassword}
            </label>
            <input
              id={`pw-input-${user.id}`}
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </form>
          <DialogFooter>
            <ButtonLoading
              form={`pw-${user.id}`}
              isLoading={pending}
              disabled={password.length < 12}
            >
              {t.common.save}
            </ButtonLoading>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isProcessor && carriers && (
        <Dialog
          open={brandOpen}
          onOpenChange={(o) => {
            setBrandOpen(o)
            setBrandIds(user.brandIds ?? [])
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t.brands} · {user.name}
              </DialogTitle>
              <DialogDescription>{t.brandsHint}</DialogDescription>
            </DialogHeader>
            <BrandPicker
              carriers={carriers}
              value={brandIds}
              onChange={setBrandIds}
              label={t.brands}
              hint=""
              error={brandIds.length === 0 ? t.pickBrand : undefined}
            />
            <DialogFooter>
              <ButtonLoading
                isLoading={pending}
                disabled={brandIds.length === 0}
                onClick={() =>
                  execute(
                    () =>
                      setProcessorBrands({ id: user.id, carrierIds: brandIds }),
                    msg,
                    { onSuccess: () => setBrandOpen(false) }
                  )
                }
              >
                {t.common.save}
              </ButtonLoading>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.reset2faConfirm} · {user.name}
            </AlertDialogTitle>
            <AlertDialogDescription>{t.reset2faBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => execute(() => resetUserTwoFactor(user.id), msg)}
            >
              {t.reset2fa}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
