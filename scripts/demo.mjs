import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { randomBytes } from "node:crypto"
import { parse } from "dotenv"
const contents = existsSync(".env") ? readFileSync(".env", "utf8") : readFileSync(".env.example", "utf8")
const config = parse(contents)
if ((process.env.DEMO_MODE ?? config.DEMO_MODE) !== "true")
  throw new Error("Demo mode is off. Use a separate local development database.")
if (!config.AUTH_SECRET && !process.env.AUTH_SECRET) {
  if (!/^AUTH_SECRET=\s*$/m.test(contents)) throw new Error("Set AUTH_SECRET in .env")
  writeFileSync(
    ".env",
    contents.replace(/^AUTH_SECRET=[ \t]*$/m, "AUTH_SECRET=" + randomBytes(32).toString("base64url")),
    { mode: 0o600 },
  )
} else if (!existsSync(".env")) writeFileSync(".env", contents, { flag: "wx", mode: 0o600 })
