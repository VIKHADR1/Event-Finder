import Image from "next/image"
import { Award, Crown, Check, TriangleAlert } from "lucide-react"
import type { CampusEvent } from "@/db/schema"
import type { progress } from "@/lib/domain"

export function Avatar({
  person,
  size = 34,
}: {
  person: { name: string; avatar: string | null }
  size?: number
}) {
  return person.avatar ? (
    <Image
      unoptimized
      alt={person.name}
      src={person.avatar}
      width={size}
      height={size}
      className="avatar"
    />
  ) : (
    <span
      className="avatar initials"
      title={person.name}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {person.name
        .split(" ")
        .slice(0, 2)
        .map((n) => n[0])
        .join("")}
    </span>
  )
}
export function Points({ event }: { event: Pick<CampusEvent, "pointCategory" | "pointsAwarded"> }) {
  const org = event.pointCategory === "ORGANIZER"
  const Icon = org ? Crown : Award
  return (
    <span className={"badge " + (org ? "purple" : "blue")}>
      <Icon size={15} strokeWidth={2.2} />+{event.pointsAwarded} {org ? "Organizer" : "Participation"}{" "}
      pts
    </span>
  )
}
export function Progress({ stats }: { stats: Awaited<ReturnType<typeof progress>> }) {
  const { minimum, count, participation, organizer } = stats
  const remaining = minimum - count
  return (
    <section className="panel progress">
      <div className="between flex-wrap gap-3">
        <h2>Event requirement</h2>
        <span className={"badge " + (remaining <= 0 ? "green" : "amber")}>
          {remaining <= 0 ? (
            <>
              <Check size={15} /> Requirement met
            </>
          ) : (
            <>
              <TriangleAlert size={15} /> {remaining} more event{remaining === 1 ? "" : "s"} needed
            </>
          )}
        </span>
      </div>
      <div className="progress-value">
        <strong>{count}</strong> / {minimum} events completed
      </div>
      <progress max={minimum} value={Math.min(count, minimum)} aria-label="Verified events" />
      <div className="totals">
        <div>
          <span className="blue">
            <Award size={21} />
          </span>
          <div>
            <strong>{participation}</strong>Participation points
          </div>
        </div>
        <div>
          <span className="purple">
            <Crown size={21} />
          </span>
          <div>
            <strong>{organizer}</strong>Organizer points
          </div>
        </div>
      </div>
    </section>
  )
}
export function Rays() {
  return (
    <svg width="33" height="34" viewBox="0 0 33 34" fill="none" className="rays" aria-hidden>
      <path
        d="M5 13 9 3m5 15L26 7m-7 20 11-2"
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
