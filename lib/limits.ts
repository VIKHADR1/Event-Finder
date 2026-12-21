import { createHash } from "node:crypto"
import { lt, sql } from "drizzle-orm"
import { db } from "@/db"
import { limits } from "@/db/schema"
import { Problem } from "./domain"

export const domain = (process.env.UNIVERSITY_DOMAIN || "campus.edu").toLowerCase()
export function clientIp(headers: Headers) {
  const header = process.env.TRUSTED_IP_HEADER
  return header ? headers.get(header)?.split(",")[0].trim() || "unknown" : "unknown"
}
export async function rateLimit(name: string, identity: string, max: number, seconds = 60) {
  const key = name + ":" + createHash("sha256").update(identity).digest("hex")
  const expires = new Date(Date.now() + seconds * 1000)
  const [row] = await db
    .insert(limits)
    .values({ key, hits: 1, expires })
    .onConflictDoUpdate({
      target: limits.key,
      set: {
        hits: sql`case when ${limits.expires}<=now() then 1 else ${limits.hits}+1 end`,
        expires: sql`case when ${limits.expires}<=now() then excluded.expires else ${limits.expires} end`,
      },
    })
    .returning({ hits: limits.hits })
  if (row.hits > max)
    throw new Problem("Too many requests. Please try again shortly.", 429, "RATE_LIMIT")
  if (Math.random() < 0.01) await db.delete(limits).where(lt(limits.expires, new Date()))
}
