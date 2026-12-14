"use client"

import { useState } from "react"
import { deleteCatalogItem, saveStore } from "@/actions/catalog"
import { useForm } from "react-hook-form"
import { Pencil, Plus } from "lucide-react"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { StoreInput } from "@/schemas/catalog-schema"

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
import {
  SwitchField,
  TextField,
  TextareaField,
} from "@/components/admin/fields"
import { useAction } from "@/components/admin/use-action"

type T = DictionaryType["stores"] & { common: DictionaryType["common"] }

const EMPTY: StoreInput = {
  nameEn: "",
  nameZh: "",
  address: "",
  city: "Toronto",
  province: "ON",
  postalCode: "",
  phone: "",
  hoursEn: "",
  hoursZh: "",
  mapUrl: "",
  active: true,
  sortOrder: 0,
}

export function StoreDialog({
  t,
  store,
}: {
  t: T
  store?: StoreInput & { id: string }
}) {
  const [open, setOpen] = useState(false)
  const form = useForm<StoreInput>({ defaultValues: store ?? EMPTY })
  const { pending, execute } = useAction()

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) form.reset(store ?? EMPTY)
      }}
    >
      <DialogTrigger asChild>
        {store ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`${t.common.edit} ${store.nameEn}`}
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
        className="max-h-[90svh] overflow-y-auto sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{store ? t.edit : t.add}</DialogTitle>
          <DialogDescription>{t.subtitle}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id="store-form"
            className="grid gap-4"
            onSubmit={form.handleSubmit((values) =>
              execute(
                () => saveStore({ ...values, id: store?.id }),
                { saved: t.common.saved, error: t.common.error },
                { form, onSuccess: () => setOpen(false) }
              )
            )}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="nameEn"
                label={t.nameEn}
              />
              <TextField
                control={form.control}
                name="nameZh"
                label={t.nameZh}
              />
            </div>
            <TextField
              control={form.control}
              name="address"
              label={t.address}
              autoComplete="street-address"
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField control={form.control} name="city" label={t.city} />
              <TextField
                control={form.control}
                name="province"
                label={t.province}
              />
              <TextField
                control={form.control}
                name="postalCode"
                label={t.postalCode}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="phone"
                label={t.phone}
                type="tel"
                inputMode="tel"
              />
              <TextField
                control={form.control}
                name="mapUrl"
                label={t.mapUrl}
                inputMode="url"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextareaField
                control={form.control}
                name="hoursEn"
                label={t.hoursEn}
                rows={3}
              />
              <TextareaField
                control={form.control}
                name="hoursZh"
                label={t.hoursZh}
                rows={3}
              />
            </div>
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
          {store ? (
            <DeleteButton
              action={() => deleteCatalogItem({ kind: "store", id: store.id })}
              t={t.common as never}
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
            <ButtonLoading form="store-form" isLoading={pending}>
              {t.common.save}
            </ButtonLoading>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
