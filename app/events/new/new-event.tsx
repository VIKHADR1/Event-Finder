"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { ImageUp, CalendarDays, Ticket, NotebookText } from "lucide-react"
import { eventSchema, faculties, mediaSchema } from "@/lib/validation"
import { localTime } from "@/lib/time"
import { send, response, message } from "@/lib/client"
async function upload(file: File) {
  const result = mediaSchema.safeParse({ type: file.type, size: file.size })
  if (!result.success) throw new Error("Choose a JPEG, PNG or WebP under 5 MB.")
  const { id, userId, url } = await send({ action: "upload", media: result.data })
  if (url) {
    const upload = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    })
    if (!upload.ok) throw new Error("Upload failed. Please select your photo again.")
  }
  await response(
    await fetch("/api/media/" + userId + "/" + id, {
      method: "POST",
      headers: { "X-File-Type": file.type, "X-File-Size": String(file.size) },
      body: url ? undefined : file,
    }),
  )
  return id
}
export function NewEvent({ immediate, faculty }: { immediate: boolean; faculty: string }) {
  const [required, setRequired] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  async function submit(data: FormData) {
    setError("")
    setBusy(true)
    const get = (name: string) => String(data.get(name) || "")
    const time = (name: string) => localTime(get(name)).toISOString()
    try {
      const event = eventSchema.safeParse({
        title: get("title"),
        club: get("club"),
        faculty: get("faculty"),
        summary: get("summary"),
        description: get("description"),
        location: get("location"),
        startsAt: time("startsAt"),
        endsAt: time("endsAt"),
        pointCategory: get("category"),
        pointsAwarded: Number(get("points")),
        requiresRegistration: required,
        registrationDeadline: get("deadline") ? time("deadline") : null,
        capacity: get("capacity") ? Number(get("capacity")) : null,
        tags: get("tags")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      })
      if (!event.success) {
        const issue = event.error.issues[0]
        throw new Error(issue.path.join(" ") + " · " + issue.message)
      }
      const photo = data.get("photo")
      const coverId = photo instanceof File && photo.size ? await upload(photo) : undefined
      const { id } = await send({ action: "create", event: { ...event.data, coverId } })
      router.push("/events/" + id)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void submit(new FormData(e.currentTarget))
      }}
    >
      <section className="panel block-panel form-grid">
        <h2>
          <NotebookText />
          Event details
        </h2>
        <label className="field wide">
          Title
          <input name="title" required minLength={4} maxLength={100} placeholder="What’s happening?" />
        </label>
        <label className="field">
          Club or host
          <input required name="club" minLength={2} maxLength={100} />
        </label>
        <label className="field">
          Faculty
          <select name="faculty" defaultValue={faculty}>
            {faculties.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="field wide">
          Summary
          <input
            name="summary"
            required
            minLength={8}
            maxLength={220}
            placeholder="A short introduction for students"
          />
        </label>
        <label className="field wide">
          Full details
          <textarea
            rows={5}
            required
            minLength={12}
            maxLength={12000}
            name="description"
            placeholder="Include the agenda, what to bring and who can attend."
          />
        </label>
        <label className="field wide">
          Tags
          <input name="tags" placeholder="Up to eight tags, separated by commas" />
        </label>
        <label className="field wide upload">
          <span className="flex items-center gap-2">
            <ImageUp size={17} />
            Cover photo
          </span>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          <small>Optional · JPG, PNG or WebP · Up to 5 MB</small>
        </label>
      </section>
      <section className="panel block-panel form-grid">
        <h2>
          <CalendarDays />
          Time and place
        </h2>
        <label className="field wide">
          Location
          <input
            name="location"
            required
            maxLength={240}
            placeholder="Building and room, or meeting link"
          />
        </label>
        <label className="field">
          Starts
          <input type="datetime-local" name="startsAt" required />
        </label>
        <label className="field">
          Ends
          <input type="datetime-local" name="endsAt" required />
        </label>
      </section>
      <section className="panel block-panel form-grid">
        <h2>
          <Ticket />
          Attendance and points
        </h2>
        <label className="field">
          Point category
          <select name="category">
            <option value="PARTICIPATION">Participation</option>
            <option value="ORGANIZER">Organizer</option>
          </select>
        </label>
        <label className="field">
          Points per verified student
          <input name="points" type="number" min={1} max={1000} required defaultValue={10} />
        </label>
        <label className="choice wide">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
          Require registration
        </label>
        {required ? (
          <>
            <label className="field">
              Capacity
              <input name="capacity" type="number" min={1} max={100000} placeholder="Unlimited" />
            </label>
            <label className="field">
              Registration deadline
              <input name="deadline" type="datetime-local" />
              <small>Defaults to the start time.</small>
            </label>
          </>
        ) : (
          <p className="muted wide">Students can walk in and check in on site.</p>
        )}
      </section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn self-end" disabled={busy}>
        {busy ? "Saving…" : immediate ? "Publish event" : "Submit for review"}
      </button>
    </form>
  )
}
