"use client"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, use, useState, useEffect, useRef, useTransition } from "react"
import Link from "next/link"
import {
  ArrowDownWideNarrow,
  ChevronDown,
  SlidersHorizontal,
  Search,
  X,
  CalendarDays,
  GraduationCap,
  Ticket,
  UsersRound,
  Award,
  Crown,
  LayoutGrid,
  CalendarSearch,
  ChevronRight,
} from "lucide-react"
import { Connection } from "./connection"
import { faculties, type FeedFilters } from "@/lib/validation"
import { Rays } from "./ui"
import { EventCard, type CardRow } from "./event-card"

const tabs = [
  ["", "All events", LayoutGrid],
  ["PARTICIPATION", "Participation", Award],
  ["ORGANIZER", "Organizer", Crown],
] as const
type PageData = { rows: CardRow[]; next: string | null }
type Props = {
  notice?: React.ReactNode
  hideEmpty?: boolean
  filters: FeedFilters
  result: Promise<PageData> | PageData
  loggedIn: boolean
}
export function Discovery({ filters: f, result, loggedIn, notice, hideEmpty }: Props) {
  const params = useSearchParams()
  const router = useRouter()
  const [pending, transition] = useTransition()
  const [open, setOpen] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(f.q)
  const [applied, setApplied] = useState(f.q)
  if (applied !== f.q) {
    setApplied(f.q)
    setQuery(f.q)
  }
  const filterCount = [f.date !== "upcoming", f.faculty, f.access, f.availability].filter(Boolean).length
  function url(changes: Record<string, string>, reset = false) {
    const p = new URLSearchParams(reset ? "" : params.toString())
    if (reset && f.saved) p.set("saved", "1")
    p.delete("cursor")
    for (const [key, value] of Object.entries(changes)) {
      if (value) p.set(key, value)
      else p.delete(key)
    }
    return "/" + (p.size ? "?" + p : "")
  }
  function update(changes: Record<string, string>, reset = false) {
    if (reset) setQuery("")
    const href = url(reset ? {} : { q: query.trim(), ...changes }, reset)
    transition(() => router.replace(href, { scroll: false }))
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault()
        search.current?.focus()
      }
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", shortcut)
    return () => document.removeEventListener("keydown", shortcut)
  }, [])
  useEffect(() => {
    if (query.trim() === f.q) return
    const p = new URLSearchParams(params.toString())
    if (query.trim()) p.set("q", query.trim())
    else p.delete("q")
    p.delete("cursor")
    const timer = setTimeout(() => transition(() => router.replace("/?" + p, { scroll: false })), 280)
    return () => clearTimeout(timer)
  }, [query, params, router, f.q])
  function radios(name: "access" | "availability" | "date", options: string[][]) {
    return options.map(([value, label]) => (
      <label className="choice" key={value}>
        <input
          type="radio"
          name={name}
          value={value}
          checked={(f[name] || "") === value}
          onChange={() =>
            update({
              [name]: value,
              ...(name === "date" && value !== "range" ? { from: "", to: "" } : {}),
            })
          }
        />
        {label}
      </label>
    ))
  }
  return (
    <>
      <div className="intro">
        <h1>
          {f.saved ? "Saved events" : "Discover events"}
          <Rays />
        </h1>
        <div className="searchbar">
          <Search size={20} />
          <input
            type="text"
            maxLength={100}
            ref={search}
            aria-label="Search events"
            placeholder="Search events, clubs, locations..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={17} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      </div>
      <div className="discovery">
        {open && <button className="scrim" aria-label="Close filters" onClick={() => setOpen(false)} />}
        <aside className={"filters panel " + (open ? "visible" : "")}>
          <div className="between">
            <h2>
              <SlidersHorizontal size={19} />
              Filters
            </h2>
            <button onClick={() => update({}, true)} className="reset">
              Reset all
            </button>
          </div>
          <fieldset>
            <legend>
              <CalendarDays />
              Date
            </legend>
            {radios("date", [
              ["upcoming", "All upcoming"],
              ["today", "Today"],
              ["week", "This week"],
              ["range", "Custom range"],
            ])}
            {f.date === "range" && (
              <div className="dates">
                <label>
                  From
                  <input
                    type="date"
                    value={f.from || ""}
                    onChange={(e) => update({ from: e.target.value })}
                  />
                </label>
                <label>
                  To
                  <input
                    type="date"
                    min={f.from}
                    value={f.to || ""}
                    onChange={(e) => update({ to: e.target.value })}
                  />
                </label>
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend>
              <GraduationCap />
              Faculty
            </legend>
            <div className="select">
              <select
                aria-label="Faculty"
                value={f.faculty || ""}
                onChange={(e) => update({ faculty: e.target.value })}
              >
                <option value="">All faculties</option>
                {faculties.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </div>
          </fieldset>
          <fieldset>
            <legend>
              <Ticket />
              Registration
            </legend>
            {radios("access", [
              ["", "All types"],
              ["required", "Registration required"],
              ["open", "Open walk-in"],
            ])}
          </fieldset>
          <fieldset>
            <legend>
              <UsersRound />
              Availability
            </legend>
            {radios("availability", [
              ["", "All events"],
              ["seats", "Seats left"],
              ["waitlist", "Waitlist"],
            ])}
          </fieldset>
          <button className="btn mobile-filter" onClick={() => setOpen(false)}>
            Show events
          </button>
        </aside>
        <section className="results" aria-label="Events" aria-busy={pending}>
          <div className="toolbar">
            <button className="mobile-filter btn outline" onClick={() => setOpen(true)}>
              <SlidersHorizontal size={16} />
              Filters {filterCount || ""}
            </button>
            <div className="tabs">
              {tabs.map(([value, name, Icon]) => (
                <button
                  key={name}
                  aria-pressed={value === (f.category || "")}
                  onClick={() => update({ category: value })}
                >
                  <Icon size={18} />
                  {name}
                </button>
              ))}
            </div>
            <div className="sort">
              <ArrowDownWideNarrow size={18} />
              <select
                aria-label="Sort by"
                value={f.sort}
                onChange={(e) => update({ sort: e.target.value })}
              >
                <option value="soonest">Soonest</option>
                <option value="points">Most points</option>
                <option value="popular">Most popular</option>
                <option value="newest">Newest</option>
              </select>
              <ChevronDown size={15} />
            </div>
          </div>
          {notice}
          <Suspense fallback={<Connection>Loading events…</Connection>}>
            <Results
              hideEmpty={hideEmpty}
              filters={f}
              result={result}
              loggedIn={loggedIn}
              filterCount={filterCount}
              url={url}
              reset={() => update({}, true)}
            />
          </Suspense>
        </section>
      </div>
    </>
  )
}

function Results({
  hideEmpty,
  filters: f,
  result,
  loggedIn,
  filterCount,
  url,
  reset,
}: Props & {
  filterCount: number
  url: (changes: Record<string, string>) => string
  reset: () => void
}) {
  const { rows, next } = "rows" in result ? result : use(result)
  return (
    <>
      <div className="cards">
        {rows.map((row, i) => (
          <EventCard key={row.event.id} row={row} loggedIn={loggedIn} priority={i < 2} />
        ))}
      </div>
      {!hideEmpty && !rows.length && (
        <div className="empty panel">
          <CalendarSearch size={38} />
          <h2>
            {f.saved && !filterCount && !f.q && !f.category
              ? "No saved events yet"
              : "No matching events"}
          </h2>
          <p>
            {f.saved
              ? "Bookmark events to keep them here."
              : "Try a different keyword or a wider date range."}
          </p>
          {f.saved ? (
            <Link href="/" className="btn">
              Discover events
            </Link>
          ) : (
            <button className="btn" onClick={() => reset()}>
              Clear filters
            </button>
          )}
        </div>
      )}
      <div className="pagination">
        {f.cursor && (
          <Link className="btn outline" href={url({})}>
            First page
          </Link>
        )}
        {next && (
          <Link className="btn" href={url({ cursor: next })}>
            Next events
            <ChevronRight size={16} />
          </Link>
        )}
      </div>
    </>
  )
}
