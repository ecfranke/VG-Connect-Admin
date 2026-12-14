"use client"

import type { ReactNode } from "react"
import type { Control, FieldPath, FieldValues } from "react-hook-form"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

type Base<T extends FieldValues> = {
  control: Control<T>
  name: FieldPath<T>
  label: string
  hint?: string
}

export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  type = "text",
  placeholder,
  inputMode,
  step,
  prefix,
  autoComplete,
}: Base<T> & {
  type?: string
  placeholder?: string
  inputMode?: "text" | "decimal" | "numeric" | "email" | "tel" | "url"
  step?: string
  prefix?: ReactNode
  autoComplete?: string
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="content-start">
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <div className="relative">
              {prefix && (
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-muted-foreground">
                  {prefix}
                </span>
              )}
              <Input
                type={type}
                placeholder={placeholder}
                inputMode={inputMode}
                step={step}
                autoComplete={autoComplete}
                className={prefix ? "ps-7" : undefined}
                {...field}
                value={field.value ?? ""}
                // A scroll wheel over a focused number box silently changes it
                onWheel={
                  type === "number" ? (e) => e.currentTarget.blur() : undefined
                }
              />
            </div>
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function TextareaField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  rows = 4,
  placeholder,
}: Base<T> & { rows?: number; placeholder?: string }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="content-start">
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Textarea
              rows={rows}
              placeholder={placeholder}
              // Grow with the text instead of hiding it behind a scrollbar
              className="field-sizing-content max-h-[60vh]"
              style={{ minHeight: `calc(${rows} * 1.5em + 1rem)` }}
              {...field}
              value={field.value ?? ""}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  options,
  placeholder,
}: Base<T> & {
  options: { value: string; label: ReactNode }[]
  placeholder?: string
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="content-start">
          <FormLabel>{label}</FormLabel>
          <Select onValueChange={field.onChange} value={field.value ?? ""}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function SwitchField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  inline,
}: Base<T> & {
  /** Sits next to a text field: same 36px height as the input beside it */
  inline?: boolean
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem
          className={
            inline
              ? "flex h-9 items-center justify-between gap-4 rounded-md border px-3"
              : "flex items-center justify-between gap-4 rounded-lg border p-3"
          }
        >
          <div className="space-y-0.5">
            <FormLabel>{label}</FormLabel>
            {hint && <FormDescription>{hint}</FormDescription>}
          </div>
          <FormControl>
            <Switch checked={!!field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  )
}
