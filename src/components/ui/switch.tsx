"use client"

import * as SwitchPrimitives from "@radix-ui/react-switch"

import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export function Switch({
  className,
  ...props
}: ComponentProps<typeof SwitchPrimitives.Root>) {
  return (
    <SwitchPrimitives.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
        // Off state must stay visible: light mode draws the track's edge
        // (#8e8e93 on white ≈ 3.3:1); dark mode's white knob on #424245 ≈ 10:1
        "data-[state=unchecked]:outline-1 data-[state=unchecked]:-outline-offset-1 data-[state=unchecked]:outline-[#8e8e93] dark:data-[state=unchecked]:outline-0",
        className
      )}
      {...props}
    >
      <SwitchPrimitives.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)] ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0 rtl:data-[state=checked]:-translate-x-4"
        )}
      />
    </SwitchPrimitives.Root>
  )
}
