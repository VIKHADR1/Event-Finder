import { cpSync } from "node:fs"
import { execFileSync } from "node:child_process"
execFileSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "frontend", "--webpack"], {
  stdio: "inherit",
})
cpSync("public/photos", "frontend/out/photos", { recursive: true })
cpSync("app/icon.svg", "frontend/out/icon.svg")
