import type { ReactNode } from "react"

export function PageHeader({
  title,
  subtitle,
  actions,
  actionsClassName,
  back,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  /** e.g. "max-md:hidden" when phones show the actions elsewhere */
  actionsClassName?: string
  back?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className={`flex flex-wrap gap-2 ${actionsClassName ?? ""}`}>
          {actions}
        </div>
      )}
    </div>
  )
}

export function PageBody({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1200px] gap-6 p-4 md:p-6">
      {children}
    </div>
  )
}
