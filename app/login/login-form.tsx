"use client"
import { useState } from "react"
import { signIn } from "next-auth/react"
import { ChevronDown, ArrowRight } from "lucide-react"
import { Avatar, Rays } from "@/components/ui"
import { demoUsers, demoPassword } from "@/lib/demo"
import { credentialsSchema, faculties, studentDomain } from "@/lib/validation"
import { message, send } from "@/lib/client"

export function LoginForm({
  domain,
  demo,
  signupEnabled,
  sso,
  next,
  authError,
}: {
  domain: string
  demo: boolean
  signupEnabled: boolean
  sso: boolean
  next: string
  authError: boolean
}) {
  const [signup, toggle] = useState(false)
  const [error, setError] = useState(authError ? "Sign-in failed. Please try again." : "")
  const [busy, setBusy] = useState(false)
  async function login(email: string, password: string, extra?: FormData) {
    setBusy(true)
    setError("")
    try {
      const result = credentialsSchema.safeParse({ email, password })
      if (!result.success) throw new Error("Enter a valid email and password.")
      if (extra && !studentDomain(result.data.email, domain))
        throw new Error("Use your @" + domain + " email.")
      if (extra)
        await send({
          action: "signup",
          user: {
            ...result.data,
            name: String(extra.get("name")),
            faculty: faculties[Number(extra.get("faculty"))],
            year: Number(extra.get("year")),
          },
        })
      const res = await signIn("credentials", { ...result.data, redirect: false, redirectTo: next })
      if (res?.error)
        throw new Error(
          res.code === "rate_limit"
            ? "Too many attempts. Try again in a few minutes."
            : "Incorrect email or password.",
        )
      window.location.assign(next)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <div className="login-wrap">
      <div className="panel block-panel">
        <h1>
          {signup ? "Join CampusPulse" : "Welcome back"}
          <Rays />
        </h1>
        <p className="muted mb-6 mt-2">
          {signup ? "Create a student account." : "Sign in with your university account."}
        </p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            void login(
              String(data.get("email")),
              String(data.get("password")),
              signup ? data : undefined,
            )
          }}
        >
          {signup && (
            <>
              <label className="field">
                Full name
                <input required name="name" minLength={2} maxLength={80} />
              </label>
              <div className="grid gap-3 grid-cols-2">
                <label className="field">
                  Faculty
                  <select name="faculty">
                    {faculties.map((faculty, i) => (
                      <option key={faculty} value={i}>
                        {faculty}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Year
                  <input name="year" type="number" required defaultValue="1" min={1} max={8} />
                </label>
              </div>
            </>
          )}
          <label className="field">
            University email
            <input
              required
              type="email"
              autoComplete="username"
              name="email"
              placeholder={"you@" + domain}
            />
          </label>
          <label className="field">
            Password
            <input
              required
              type="password"
              name="password"
              placeholder={signup ? "At least 10 characters" : "Enter password"}
              minLength={signup ? 10 : 1}
              autoComplete={signup ? "new-password" : "current-password"}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn" disabled={busy}>
            {busy ? "Signing in…" : signup ? "Create account" : "Sign in"}
            <ArrowRight size={16} />
          </button>
          {sso && (
            <button
              type="button"
              className="btn outline"
              onClick={() => signIn("university", { redirectTo: next })}
            >
              University SSO
            </button>
          )}
          {signupEnabled && (
            <button
              type="button"
              className="accent-text"
              onClick={() => {
                toggle(!signup)
                setError("")
              }}
            >
              {signup ? "Already registered? Sign in" : "Create a student account"}
            </button>
          )}
        </form>
      </div>
      {demo && (
        <details open className="panel demo">
          <summary className="between">
            <h2>Demo Accounts</h2>
            <ChevronDown size={18} />
          </summary>
          <p className="muted">
            Select an account to sign in. Shared password <strong>{demoPassword}</strong>
          </p>
          {demoUsers.map((d) => (
            <button
              key={d.email}
              className="person"
              disabled={busy}
              onClick={() => login(d.email, demoPassword)}
            >
              <Avatar person={{ name: d.name, avatar: "/people/" + d.photo + ".jpg" }} />
              <span>
                {d.email}
                <small>{d.detail}</small>
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
        </details>
      )}
    </div>
  )
}
