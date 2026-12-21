import { current } from "@/auth"
import { managedEvent, activeRoster, rosterRows, csvCell } from "@/lib/roster"
import { registrations } from "@/db/schema"
import { Problem } from "@/lib/domain"
import { failure } from "@/lib/http"
import { rateLimit } from "@/lib/limits"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await current()
    if (!user) throw new Problem("Sign in first.", 401, "LOGIN")
    const { id } = await params
    const event = await managedEvent(id, user)
    if (!event) throw new Problem("Roster unavailable.", 403, "FORBIDDEN")
    await rateLimit("csv", user.id, 15)
    const rows = await rosterRows().where(activeRoster(id)).orderBy(registrations.queuedAt)
    const csv = [
      [
        "Event",
        "Name",
        "Student ID",
        "Email",
        "Status",
        "Joined (UTC)",
        "Check-in (UTC)",
        "Category",
        "Net points",
      ],
      ...rows.map((r) => [
        event.title,
        r.name,
        r.studentId,
        r.email,
        r.status,
        r.joined.toISOString(),
        r.checkedInAt?.toISOString(),
        event.pointCategory,
        r.points,
      ]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
    return new Response("\ufeff" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="attendance-' + id + '.csv"',
        "Cache-Control": "private, no-store",
      },
    })
  } catch (e) {
    return failure(e)
  }
}
