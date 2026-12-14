"use client"

import { PanelLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"

export function ToggleMobileSidebar({ label }: { label: string }) {
  const { isMobile, openMobile, setOpenMobile } = useSidebar()

  if (isMobile) {
    return (
      <Button
        data-sidebar="trigger"
        variant="ghost"
        size="icon"
        onClick={() => setOpenMobile(!openMobile)}
        aria-label={label}
        title={label}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
    )
  }
}
