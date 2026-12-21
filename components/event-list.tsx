import type { CampusEvent } from "@/db/schema"
import { fmt } from "@/lib/time"
import Image from "next/image"
import Link from "next/link"
export function EventItem({
  event: e,
  children,
  note,
}: {
  event: CampusEvent
  children?: React.ReactNode
  note?: string
}) {
  return (
    <div className="event-item">
      <Link href={"/events/" + e.id} className="item-link">
        <Image src={e.coverImageUrl} width={82} height={60} unoptimized alt="" />
        <div className="min-w-0">
          <strong>{e.title}</strong>
          <small>
            {fmt(e.startsAt, "MMM d, yyyy · h:mm a")}
            {note && " · " + note}
          </small>
        </div>
      </Link>
      {children}
    </div>
  )
}
