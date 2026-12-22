"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Header } from "@/components/header"
import { Discovery } from "@/components/discovery"
import { ServerContext } from "@/components/server-link"
import { Connection } from "@/components/connection"
import { feedSchema } from "@/lib/validation"
import { browse, catalog, origin, type Listing } from "../catalog"

export function Explore({ snapshot }: { snapshot: Listing[] }) {
  const params = useSearchParams()
  const filters = feedSchema.parse(Object.fromEntries(params))
  const [events, setEvents] = useState(snapshot)
  const [now, setNow] = useState(() => new Date())
  const [state, setState] = useState<"connecting" | "live" | "failed">("connecting")
  const [destination, setDestination] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const connectedAt = useRef(0)
  const pending = useRef<Promise<void> | null>(null)
  const target = useRef<string | null>(null)

  const refresh = useCallback(() => {
    if (pending.current) return pending.current
    setState("connecting")
    pending.current = (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const fresh = await catalog(AbortSignal.timeout(30000))
          connectedAt.current = Date.now()
          setEvents(fresh)
          setNow(new Date())
          setState("live")
          return
        } catch {
          if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)))
        }
      }
      setState("failed")
    })().finally(() => {
      pending.current = null
    })
    return pending.current
  }, [])
  const close = useCallback(() => {
    target.current = null
    dialog.current?.close()
    setDestination(null)
  }, [])
  const open = useCallback(
    async (path: string) => {
      if (!path.startsWith("/") || path.startsWith("//")) return
      target.current = path
      setDestination(path)
      if (!dialog.current?.open) dialog.current?.showModal()
      if (Date.now() - connectedAt.current > 60000 || pending.current) await refresh()
      if (target.current === path && Date.now() - connectedAt.current <= 60000)
        location.assign(origin + path)
    },
    [refresh],
  )

  useEffect(() => {
    const start = setTimeout(() => {
      void refresh()
    }, 0)
    const tick = setInterval(() => setNow(new Date()), 60000)
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) close()
    }
    window.addEventListener("pageshow", restore)
    return () => {
      clearTimeout(start)
      clearInterval(tick)
      window.removeEventListener("pageshow", restore)
    }
  }, [refresh, close])
  useEffect(() => {
    if (!filters.saved) return
    const timer = setTimeout(() => void open("/?saved=1"), 0)
    return () => clearTimeout(timer)
  }, [filters.saved, open])

  const hasSnapshot = events.some((event) => new Date(event.endsAt) > now)
  const notice =
    state === "live" ? null : (
      <div className="feed-notice">
        {state === "connecting" ? (
          <Connection>
            {hasSnapshot ? "Refreshing event listings…" : "Connecting to campus events…"}
          </Connection>
        ) : (
          <div role="status">
            {hasSnapshot ? "Showing previously published events." : "Live events are unavailable."}{" "}
            <button onClick={() => void refresh()}>Try again</button>
          </div>
        )}
      </div>
    )

  return (
    <ServerContext.Provider value={{ origin, open }}>
      <Header user={null} />
      <main className="shell">
        <Discovery
          filters={{ ...filters, saved: undefined }}
          result={browse(events, filters, now)}
          loggedIn={false}
          notice={notice}
          hideEmpty={!hasSnapshot && state !== "live"}
        />
      </main>
      <dialog
        className="connect-dialog"
        ref={dialog}
        aria-label="CampusPulse connection"
        onCancel={close}
      >
        {state === "failed" ? (
          <>
            <h2>Couldn’t connect</h2>
            <p>Check your connection or try again in a moment.</p>
            <button className="btn" onClick={() => destination && void open(destination)}>
              Try again
            </button>
          </>
        ) : (
          <>
            <Connection>
              {state === "live" ? "Opening CampusPulse…" : "Connecting to CampusPulse…"}
            </Connection>
            <p>
              {state === "live"
                ? "Opening the live page."
                : "The event server may be waking up. This can take a minute."}
            </p>
          </>
        )}
        <button className="subtle" onClick={close}>
          Keep browsing
        </button>
      </dialog>
    </ServerContext.Provider>
  )
}
