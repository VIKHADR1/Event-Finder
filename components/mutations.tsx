"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Check, Flag, Send, X } from "lucide-react"
import type { Action } from "@/lib/validation"
import { send, message } from "@/lib/client"
function useMutation() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  async function run(action: Action, onSuccess?: () => void) {
    setError("")
    setBusy(true)
    try {
      await send(action)
      onSuccess?.()
      router.refresh()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    run,
    alert: error ? (
      <p className="error" role="alert">
        {error}
      </p>
    ) : null,
  }
}
export function Review({ id }: { id: string }) {
  const { busy, run, alert } = useMutation()
  return (
    <div>
      <div className="row-actions">
        <button
          className="btn"
          disabled={busy}
          onClick={() => run({ action: "review", eventId: id, approve: true })}
        >
          <Check size={16} />
          Approve
        </button>
        <button
          className="btn outline"
          disabled={busy}
          onClick={() => run({ action: "review", eventId: id, approve: false })}
        >
          <X size={16} />
          Reject
        </button>
      </div>
      {alert}
    </div>
  )
}
export function ManageComment({
  id,
  admin,
  reported,
}: {
  id: string
  admin: boolean
  reported: boolean
}) {
  const { busy, run, alert } = useMutation()
  const [done, setDone] = useState(false)
  return (
    <div>
      <div className="row-actions">
        {admin ? (
          <>
            <button
              className="subtle"
              disabled={busy}
              onClick={() => run({ action: "moderate", commentId: id, hide: true })}
            >
              Hide
            </button>
            {reported && (
              <button
                className="subtle"
                disabled={busy}
                onClick={() => run({ action: "moderate", commentId: id, hide: false })}
              >
                Dismiss report
              </button>
            )}
          </>
        ) : (
          <button
            className="subtle"
            disabled={busy || done || reported}
            onClick={() => run({ action: "report", commentId: id }, () => setDone(true))}
          >
            <Flag size={13} />
            {done || reported ? "Reported" : "Report"}
          </button>
        )}
      </div>
      {alert}
    </div>
  )
}
export function CommentForm({ eventId }: { eventId: string }) {
  const { run, busy, alert } = useMutation()
  const [body, setBody] = useState("")
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void run({ action: "comment", eventId, body }, () => setBody(""))
      }}
      className="stack mt-5"
    >
      <label className="field">
        <textarea
          aria-label="Your comment"
          value={body}
          required
          maxLength={1200}
          placeholder="Ask a question or leave a comment…"
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      {alert}
      <button disabled={busy || !body.trim()} className="btn self-end">
        <Send size={16} />
        Post comment
      </button>
    </form>
  )
}
export function Settings({ minimum, autoApprove }: { minimum: number; autoApprove: boolean }) {
  const { run, busy, alert } = useMutation()
  const [ok, setOk] = useState(false)
  return (
    <form
      className="panel block-panel stack"
      onChange={() => setOk(false)}
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        void run(
          { action: "settings", minimum: Number(form.get("minimum")), autoApprove: form.has("auto") },
          () => setOk(true),
        )
      }}
    >
      <h2>Campus settings</h2>
      <label className="field">
        Minimum verified events
        <input name="minimum" type="number" required min={1} max={100} defaultValue={minimum} />
      </label>
      <label className="choice">
        <input type="checkbox" name="auto" defaultChecked={autoApprove} />
        Auto-approve posts by verified organizers
      </label>
      {alert}
      {ok && (
        <p role="status" className="badge green">
          Settings saved
        </p>
      )}
      <button className="btn" disabled={busy}>
        Save settings
      </button>
    </form>
  )
}
export function CheckIn({ eventId, id, present }: { eventId: string; id?: string; present?: boolean }) {
  const { run, busy, alert } = useMutation()
  const [code, setCode] = useState("")
  const [result, setResult] = useState(false)
  const [key, setKey] = useState<string>()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const requestId = key || crypto.randomUUID()
        setKey(requestId)
        void run(
          {
            action: "attend",
            eventId,
            present: !present,
            key: requestId,
            ...(id ? { registrationId: id } : { code }),
          },
          () => {
            setCode("")
            setKey(undefined)
            setResult(true)
          },
        )
      }}
    >
      <div className="row-actions">
        {!id && (
          <label className="field">
            <input
              placeholder="Student check-in code"
              aria-label="Student check-in code"
              required
              maxLength={12}
              value={code}
              onChange={(e) => {
                setKey(undefined)
                setCode(e.target.value.toUpperCase())
                setResult(false)
              }}
            />
          </label>
        )}
        <button className={"btn " + (present ? "outline" : "")} disabled={busy}>
          {present ? "Undo check-in" : "Check in"}
        </button>
      </div>
      {alert}
      {!id && result && (
        <p className="badge green" role="status">
          Attendance verified
        </p>
      )}
    </form>
  )
}
