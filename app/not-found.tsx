import Link from "next/link"
import { CalendarX } from "lucide-react"
export default function NotFound() {
  return (
    <section className="panel empty mt-10">
      <CalendarX size={32} />
      <h1>Page unavailable</h1>
      <p>This page may be private or the link may have changed.</p>
      <Link href="/" className="btn">
        Discover events
      </Link>
    </section>
  )
}
