import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTypes from "eslint-config-next/typescript"
export default defineConfig([
  ...nextVitals,
  ...nextTypes,
  globalIgnores([
    "frontend/.next/**",
    "frontend/out/**",
    "frontend/next-env.d.ts",
    ".next/**",
    ".verify/**",
    ".github/modernize/.runtime/**",
    "next-env.d.ts",
  ]),
])
