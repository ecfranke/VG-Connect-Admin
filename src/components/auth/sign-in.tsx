import { Suspense } from "react"

import type { DictionaryType } from "@/lib/get-dictionary"

import {
  Auth,
  AuthDescription,
  AuthForm,
  AuthHeader,
  AuthTitle,
} from "./auth-layout"
import { SignInForm } from "./sign-in-form"

export function SignIn({ dictionary }: { dictionary: DictionaryType }) {
  return (
    <Auth dictionary={dictionary}>
      <AuthHeader>
        <AuthTitle>{dictionary.auth.title}</AuthTitle>
        <AuthDescription>{dictionary.auth.description}</AuthDescription>
      </AuthHeader>
      <AuthForm>
        <Suspense>
          <SignInForm t={dictionary.auth} />
        </Suspense>
      </AuthForm>
    </Auth>
  )
}
