"use client"
import { usePathname, useSearchParams } from "next/navigation"
import { ServerLink as Link } from "./server-link"
import { signOut } from "next-auth/react"
import { useRef } from "react"
import {
  Bookmark,
  CalendarDays,
  Compass,
  LayoutDashboard,
  Plus,
  UserRound,
  ChevronDown,
  LogOut,
  Settings2,
} from "lucide-react"
import type { Member } from "@/db/schema"
import { Avatar } from "./ui"

export function Header({ user }: { user: Member | null }) {
  const path = usePathname()
  const saved = useSearchParams().get("saved") === "1"
  const menu = useRef<HTMLDetailsElement>(null)
  const links = [
    { href: "/", label: "Discover", Icon: Compass, active: path === "/" && !saved },
    {
      href: "/dashboard",
      label: "Dashboard",
      Icon: LayoutDashboard,
      active: path === "/dashboard" || path === "/profile",
    },
    { href: "/?saved=1", label: "Saved", Icon: Bookmark, active: path === "/" && saved },
    ...(user && user.role !== "STUDENT"
      ? [{ href: "/admin", label: "Console", Icon: Settings2, active: path.startsWith("/admin") }]
      : []),
  ]
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" href="/">
          <span>
            <CalendarDays size={24} strokeWidth={2.4} />
          </span>
          CampusPulse
        </Link>
        <nav aria-label="Main">
          {links.map(({ href, Icon, label, active }) => (
            <Link
              key={label}
              href={href}
              className={active ? "current" : ""}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="account">
          <Link className="btn post" href="/events/new">
            <Plus size={18} strokeWidth={2.4} />
            Post event
          </Link>
          {user ? (
            <details
              ref={menu}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
              }}
            >
              <summary aria-label="Account menu">
                <Avatar person={user} size={36} />
                <ChevronDown size={16} />
              </summary>
              <div className="user-popover panel">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
                <Link
                  href="/profile"
                  onClick={() => {
                    if (menu.current) menu.current.open = false
                  }}
                >
                  <UserRound size={16} />
                  My profile
                </Link>
                <button onClick={() => signOut({ redirectTo: "/" })}>
                  <LogOut size={16} />
                  Sign out
                </button>
              </div>
            </details>
          ) : (
            <Link href="/login" className="sign-in">
              <UserRound size={18} />
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
