"use client"

import { useParams, useSearchParams } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { signIn } from "next-auth/react"
import { useForm } from "react-hook-form"

import type { DictionaryType } from "@/lib/get-dictionary"
import type { LocaleType, SignInFormType } from "@/types"

import { SignInSchema } from "@/schemas/sign-in-schema"

import { toast } from "@/hooks/use-toast"
import { ButtonLoading } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

// Only allow redirects back into this app (prevents open-redirect abuse)
function safeRedirect(value: string | null, locale: LocaleType) {
  if (value && value.startsWith("/") && !value.startsWith("//")) return value
  return `/${locale}`
}

export function SignInForm({ t }: { t: DictionaryType["auth"] }) {
  const params = useParams()
  const searchParams = useSearchParams()
  const locale = params.lang as LocaleType

  const form = useForm<SignInFormType>({
    resolver: zodResolver(SignInSchema),
    defaultValues: { email: "", password: "" },
  })
  const { isSubmitting } = form.formState

  async function onSubmit(data: SignInFormType) {
    const result = await signIn("credentials", {
      redirect: false,
      email: data.email,
      password: data.password,
    })

    if (!result || result.error) {
      toast({
        variant: "destructive",
        title: t.failed,
        description: result?.error === "LOCKED" ? t.locked : t.invalid,
      })
      form.resetField("password")
      return
    }

    // Full page load so no cached pre-login redirect is reused
    window.location.assign(safeRedirect(searchParams.get("redirectTo"), locale))
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6">
        <div className="grid gap-4">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.email}</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    autoFocus
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.password}</FormLabel>
                <FormControl>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <ButtonLoading isLoading={isSubmitting} disabled={isSubmitting}>
          {t.submit}
        </ButtonLoading>
      </form>
    </Form>
  )
}
