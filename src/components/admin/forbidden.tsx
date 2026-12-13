import { ShieldAlert } from "lucide-react"

export function Forbidden({ locale }: { locale: "en" | "zh" }) {
  return (
    <div className="container grid min-h-[60vh] place-items-center p-6 text-center">
      <div className="max-w-sm space-y-3">
        <ShieldAlert
          className="mx-auto size-10 text-muted-foreground"
          aria-hidden
        />
        <h1 className="text-xl font-semibold">
          {locale === "zh" ? "没有权限" : "You don’t have access to this page"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {locale === "zh"
            ? "请联系店主为你的账号开通相应角色。"
            : "Ask the store owner to give your account the right role."}
        </p>
      </div>
    </div>
  )
}
