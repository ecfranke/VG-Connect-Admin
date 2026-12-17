"use client"

import { useState } from "react"
import { deleteCarrier, saveCarrier } from "@/actions/catalog"
import { useForm } from "react-hook-form"
import { Pencil, Plus } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { CarrierInput } from "@/schemas/catalog-schema"

import { Button, ButtonLoading } from "@/components/ui/button"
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
import { DeleteButton } from "@/components/admin/delete-button"
import { SwitchField, TextField } from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

type T = DictionaryType["carriers"] & { common: DictionaryType["common"] }

const EMPTY: CarrierInput = {
  name: "",
  nameZh: "",
  slug: "",
  parentName: "",
  brandColor: "#1d1d1f",
  logoUrl: "",
  simFee: "",
  esimFee: "",
  sortOrder: 0,
  active: true,
}

export function CarrierDialog({
  t,
  carrier,
}: {
  t: T
  carrier?: CarrierInput & { id: string }
}) {
  const [open, setOpen] = useState(false)
  const form = useForm<CarrierInput>({ defaultValues: carrier ?? EMPTY })
  const { pending, execute } = useAction()
  const msg = {
    saved: t.common.saved,
    error: t.common.error,
    errors: { duplicate: t.slugTaken, in_use: t.inUse },
  }
  const color = form.watch("brandColor")

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) form.reset(carrier ?? EMPTY)
      }}
    >
      <DialogTrigger asChild>
        {carrier ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`${t.common.edit} ${carrier.name}`}
          >
            <Pencil className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus className="me-2 size-4" aria-hidden />
            {t.add}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        mobileSheet
        className="max-h-[90svh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{carrier ? t.edit : t.add}</DialogTitle>
          <DialogDescription>{t.subtitle}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id="carrier-form"
            className="grid gap-4"
            onSubmit={form.handleSubmit((values) =>
              execute(() => saveCarrier({ ...values, id: carrier?.id }), msg, {
                form,
                onSuccess: () => setOpen(false),
              })
            )}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={form.control} name="name" label={t.name} />
              <TextField
                control={form.control}
                name="nameZh"
                label={t.nameZh}
              />
              <TextField
                control={form.control}
                name="slug"
                label={t.slug}
                hint={t.slugHint}
              />
              <TextField
                control={form.control}
                name="parentName"
                label={t.parentName}
                hint={t.parentNameHint}
              />
            </div>
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <TextField
                control={form.control}
                name="brandColor"
                label={t.brandColor}
              />
              <input
                type="color"
                aria-label={t.brandColor}
                value={/^#[0-9a-f]{6}$/i.test(color ?? "") ? color : "#1d1d1f"}
                onChange={(e) => form.setValue("brandColor", e.target.value)}
                className="h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
              />
            </div>
            <TextField
              control={form.control}
              name="logoUrl"
              label={t.logoUrl}
              hint={t.logoUrlHint}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="simFee"
                label={t.simFee}
                type="number"
                step="0.01"
                inputMode="decimal"
                prefix="$"
              />
              <TextField
                control={form.control}
                name="esimFee"
                label={t.esimFee}
                type="number"
                step="0.01"
                inputMode="decimal"
                prefix="$"
              />
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              {t.simFeeHint}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="sortOrder"
                label={t.common.sortOrder}
                type="number"
                inputMode="numeric"
              />
              <div className="self-end">
                <SwitchField
                  control={form.control}
                  name="active"
                  label={t.common.active}
                  inline
                />
              </div>
            </div>
          </form>
        </Form>
        <DialogFooter className="gap-2 sm:justify-between">
          {carrier ? (
            <DeleteButton
              action={() => deleteCarrier(carrier.id)}
              t={{ ...t.common, inUse: t.inUse }}
              onDone={() => setOpen(false)}
            />
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              type="button"
              onClick={() => setOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <ButtonLoading form="carrier-form" isLoading={pending}>
              {t.common.save}
            </ButtonLoading>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
