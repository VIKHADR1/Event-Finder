import { signedIn } from "@/auth"
import { config } from "@/lib/domain"
import { NewEvent } from "./new-event"
import { Rays } from "@/components/ui"
import { zone } from "@/lib/time"
export const metadata = { title: "Post an event" }
export default async function Page() {
  const user = await signedIn("/events/new")
  const immediate =
    user.role === "FACULTY_ADMIN" || (user.role === "ORGANIZER" && (await config()).autoApprove)
  return (
    <div className="page narrow">
      <h1>
        Post an event
        <Rays />
      </h1>
      <p className="muted mt-2 mb-6">
        {immediate
          ? "Your event will be published immediately."
          : "Faculty staff will review your event before it goes live."}{" "}
        All times use {zone}.
      </p>
      <NewEvent immediate={immediate} faculty={user.faculty} />
    </div>
  )
}
