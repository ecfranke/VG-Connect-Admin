// Text wordmark for the admin. Replace with your own logo file if you have one.
export function BrandMark() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-md bg-foreground text-[11px] font-bold text-background"
      >
        VG
      </span>
      <span>VG Connect</span>
      <span className="text-muted-foreground font-normal">Admin</span>
    </span>
  )
}
