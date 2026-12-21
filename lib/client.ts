import { actionSchema, type Action } from "./validation"
export type Reply = {
  id?: string
  userId?: string
  url?: string
  status?: "REGISTERED" | "WAITLISTED" | "CANCELLED"
  error?: { message: string }
}
export async function response(res: Response) {
  const reply: Reply = await res.json()
  if (!res.ok) throw new Error(reply.error?.message || "Request failed.")
  return reply
}
export async function send(input: Action) {
  const parsed = actionSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error([issue.path.at(-1), issue.message].join(" · "))
  }
  return response(
    await fetch("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    }),
  )
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Please try again.")
export const loginPath = () => "/login?next=" + encodeURIComponent(location.pathname + location.search)
