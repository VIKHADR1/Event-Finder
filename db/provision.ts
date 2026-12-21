import "dotenv/config"
import { hash } from "@node-rs/argon2"
import { z } from "zod"
import { db, pool } from "@/db"
import { role, users } from "@/db/schema"
import { studentDomain } from "@/lib/validation"

async function main() {
  const [email, name, faculty, access = "STUDENT", studentId] = process.argv.slice(2)
  const data = z
    .object({
      email: z.string().trim().toLowerCase().email().max(254),
      name: z.string().trim().min(2).max(80),
      faculty: z.string().trim().min(2).max(100),
      role: z.enum(role.enumValues),
      studentId: z.string().trim().min(1).max(60).optional(),
    })
    .parse({ email, name, faculty, role: access, studentId })
  if (!studentDomain(data.email, process.env.UNIVERSITY_DOMAIN || "campus.edu"))
    throw new Error("Email is outside the configured university domain.")
  const secret = process.env.PROVISION_PASSWORD
  if (secret && (secret.length < 12 || secret.length > 128))
    throw new Error("Provide a password between 12 and 128 characters.")
  if (
    !secret &&
    !(process.env.OIDC_CLIENT_ID && process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_SECRET)
  )
    throw new Error("Configure SSO or supply PROVISION_PASSWORD via a secret manager.")
  const values = { ...data, ...(secret ? { passwordHash: await hash(secret) } : {}) }
  await db.insert(users).values(values).onConflictDoUpdate({ target: users.email, set: values })
  console.log("Account provisioned for", data.email, data.role)
}
main().finally(() => pool.end())
