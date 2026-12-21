import { redirect } from "next/navigation"
import { current, sso } from "@/auth"
import { domain } from "@/lib/limits"
import { LoginForm } from "./login-form"
export const metadata = { title: "Sign in" }
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const { next, error } = await searchParams
  const to =
    typeof next === "string" && /^\/(?![\/\\])/.test(next) && !/[\r\n\t]/.test(next)
      ? next
      : "/dashboard"
  if (await current()) redirect(to.startsWith("/login") ? "/dashboard" : to)
  return (
    <LoginForm
      domain={domain}
      signupEnabled={process.env.DEMO_MODE === "true"}
      demo={
        process.env.DEMO_MODE === "true" &&
        process.env.NODE_ENV !== "production" &&
        !process.env.DEMO_ACCESS_PASSWORD
      }
      sso={sso}
      next={to}
      authError={!!error}
    />
  )
}
