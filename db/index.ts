import postgres from "postgres"
import { drizzle } from "drizzle-orm/postgres-js"
const globalDb = globalThis as typeof globalThis & { campusPool?: ReturnType<typeof postgres> }
export const pool =
  globalDb.campusPool ??
  postgres(process.env.DATABASE_URL ?? "postgres://localhost/campuspulse", {
    prepare: false,
    max: Number(process.env.POOL_SIZE || 10),
    idle_timeout: 20,
    connect_timeout: 8,
  })
if (process.env.NODE_ENV !== "production") globalDb.campusPool = pool
export const db = drizzle(pool)
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
