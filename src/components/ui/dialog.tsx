"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export function Dialog({
  ...props
}: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

export function DialogTrigger({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      className={cn("cursor-pointer", className)}
      {...props}
    />
  )
}

export function DialogPortal({
  ...props
}: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

export function DialogClose({
  ...props
}: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/80  data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        className
      )}
      {...props}
    />
  )
}

/**
 * `mobileSheet`: on phones the dialog fills the screen like an iOS sheet, and
 * its header and footer (Save / Cancel) stay pinned while the form scrolls.
 * Use it for long forms; short confirmations stay as centred dialogs.
 */
export function DialogContent({
  className,
  children,
  mobileSheet,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  mobileSheet?: boolean
}) {
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-mobile={mobileSheet ? "sheet" : undefined}
        className={cn(
          "fixed top-[50%] left-[50%] z-50 w-full max-w-[calc(100%-2rem)] grid translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border p-6 shadow-lg bg-background duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:max-w-lg",
          "group/dialog",
          mobileSheet &&
            "max-sm:inset-0 max-sm:flex max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-none max-sm:flex-col max-sm:overflow-y-auto max-sm:rounded-none max-sm:border-0",
          className
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          className="cursor-pointer absolute end-4 top-4 z-20 group-data-[mobile=sheet]/dialog:max-sm:fixed group-data-[mobile=sheet]/dialog:max-sm:top-5 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col space-y-1.5 text-center sm:text-start",
        // Pinned title bar in the phone sheet
        "group-data-[mobile=sheet]/dialog:max-sm:sticky group-data-[mobile=sheet]/dialog:max-sm:top-0 group-data-[mobile=sheet]/dialog:max-sm:z-10 group-data-[mobile=sheet]/dialog:max-sm:-mx-6 group-data-[mobile=sheet]/dialog:max-sm:-mt-6 group-data-[mobile=sheet]/dialog:max-sm:border-b group-data-[mobile=sheet]/dialog:max-sm:bg-background/90 group-data-[mobile=sheet]/dialog:max-sm:px-6 group-data-[mobile=sheet]/dialog:max-sm:py-4 group-data-[mobile=sheet]/dialog:max-sm:pe-12 group-data-[mobile=sheet]/dialog:max-sm:text-start group-data-[mobile=sheet]/dialog:max-sm:backdrop-blur-md",
        className
      )}
      {...props}
    />
  )
}

export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse sm:flex-row sm:justify-end sm:gap-x-2",
        // Pinned action bar in the phone sheet
        "group-data-[mobile=sheet]/dialog:max-sm:sticky group-data-[mobile=sheet]/dialog:max-sm:bottom-0 group-data-[mobile=sheet]/dialog:max-sm:z-10 group-data-[mobile=sheet]/dialog:max-sm:-mx-6 group-data-[mobile=sheet]/dialog:max-sm:-mb-6 group-data-[mobile=sheet]/dialog:max-sm:mt-auto group-data-[mobile=sheet]/dialog:max-sm:border-t group-data-[mobile=sheet]/dialog:max-sm:bg-background/90 group-data-[mobile=sheet]/dialog:max-sm:px-6 group-data-[mobile=sheet]/dialog:max-sm:py-3 group-data-[mobile=sheet]/dialog:max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] group-data-[mobile=sheet]/dialog:max-sm:backdrop-blur-md",
        className
      )}
      {...props}
    />
  )
}

export function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "text-lg font-semibold leading-none tracking-tight",
        className
      )}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}
