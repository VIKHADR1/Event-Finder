import { Suspense } from "react"
import { catalog } from "../catalog"
import { Explore } from "./explore"
import { Connection } from "@/components/connection"

export default async function Home() {
  // Never require database or authentication secrets in the static build.
  const snapshot = await catalog(AbortSignal.timeout(90000)).catch(() =>
    catalog(AbortSignal.timeout(60000)),
  )
  return (
    <Suspense fallback={<Connection>Opening CampusPulse…</Connection>}>
      <Explore snapshot={snapshot} />
    </Suspense>
  )
}
