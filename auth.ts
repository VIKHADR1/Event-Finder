import NextAuth, { CredentialsSignin } from "next-auth"
import type { Provider } from "next-auth/providers"
import Credentials from "next-auth/providers/credentials"
import { hash, verify } from "@node-rs/argon2"
import { eq } from "drizzle-orm"
import { cache } from "react"
import { redirect } from "next/navigation"
import { db } from "@/db"
import { users, type Member } from "@/db/schema"
import { credentialsSchema, studentDomain } from "@/lib/validation"
import { rateLimit, domain, clientIp } from "@/lib/limits"
import { Problem } from "@/lib/domain"
import { randomUUID, timingSafeEqual } from "node:crypto"
import { isDemoEmail } from "@/lib/demo"

class TooMany extends CredentialsSignin {
  code = "rate_limit"
}
let dummy: Promise<string> | undefined
const providers: Provider[] = [
  Credentials({
    credentials: { email: { type: "email" }, password: { type: "password" } },
    async authorize(raw, request) {
      const parsed = credentialsSchema.safeParse(raw)
      if (!parsed.success) return null
      const { email, password } = parsed.data
      const demo = isDemoEmail(email)
      if (demo ? process.env.DEMO_MODE !== "true" : !studentDomain(email, domain)) return null
      const ip = clientIp(request.headers)
      try {
        await rateLimit("password-ip", ip, ip === "unknown" ? 300 : 50)
        await rateLimit("password-email", email, 10, 300)
      } catch (error) {
        if (error instanceof Problem) throw new TooMany()
        throw error
      }
      const [u] = await db.select().from(users).where(eq(users.email, email))
      // Never accept the published local seed password for a hosted demo identity.
      if (demo && (process.env.NODE_ENV === "production" || process.env.DEMO_ACCESS_PASSWORD)) {
        const expected = Buffer.from(process.env.DEMO_ACCESS_PASSWORD || "")
        const given = Buffer.from(password)
        if (
          !u ||
          expected.length < 16 ||
          given.length !== expected.length ||
          !timingSafeEqual(expected, given)
        )
          return null
        return { id: u.id, email: u.email, name: u.name }
      }
      dummy ??= hash(randomUUID())
      const ok = await verify(u?.passwordHash ?? (await dummy), password)
      return ok && u?.passwordHash ? { id: u.id, email: u.email, name: u.name } : null
    },
  }),
]
export const sso = Boolean(
  process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET,
)
if (sso)
  providers.push({
    id: "university",
    name: "University SSO",
    type: "oidc",
    issuer: process.env.OIDC_ISSUER,
    clientId: process.env.OIDC_CLIENT_ID,
    clientSecret: process.env.OIDC_CLIENT_SECRET,
    checks: ["pkce", "state", "nonce"],
    authorization: { params: { scope: "openid profile email" } },
  })
export const { handlers, auth } = NextAuth({
  providers,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "university") return account?.provider === "credentials"
      const email = user.email?.toLowerCase()
      if (
        !email ||
        isDemoEmail(email) ||
        !studentDomain(email, domain) ||
        profile?.email_verified !== true
      )
        return false
      await db
        .insert(users)
        .values({ name: user.name?.slice(0, 80) || email.split("@")[0], email, faculty: "University" })
        .onConflictDoNothing()
      return true
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const [row] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, user.email.toLowerCase()))
        token.sub = row.id
        if (isDemoEmail(user.email)) token.privateDemo = true
      }
      if (
        token.email &&
        isDemoEmail(token.email) &&
        (!token.privateDemo || process.env.DEMO_MODE !== "true")
      )
        return null
      return token
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub
      return session
    },
  },
})
export const current = cache(async (): Promise<Member | null> => {
  const session = await auth()
  if (!session?.user?.id) return null
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      faculty: users.faculty,
      year: users.year,
      studentId: users.studentId,
      avatar: users.avatar,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
  return user ?? null
})
export async function signedIn(path: string) {
  const user = await current()
  if (!user) redirect("/login?next=" + encodeURIComponent(path))
  return user
}
