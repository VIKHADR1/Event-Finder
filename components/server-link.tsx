"use client"
import { createContext, useContext } from "react"
import Link from "next/link"

export const ServerContext = createContext<{ origin: string; open: (path: string) => void } | null>(null)

// Keep Next navigation on the full app. On the static site, open account
// and event routes on the first-party host only once it is ready.
export function ServerLink({ href, ...props }: React.ComponentPropsWithoutRef<"a"> & { href: string }) {
  const server = useContext(ServerContext)
  if (!server || href === "/") return <Link {...props} href={href} />
  return (
    <a
      {...props}
      href={server.origin + href}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        server.open(href)
      }}
    />
  )
}
