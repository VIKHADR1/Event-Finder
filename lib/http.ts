import { Problem } from "./domain"
import { ZodError } from "zod"
export function checkOrigin(req: Request) {
  const expected = new URL(process.env.AUTH_URL || req.url).origin
  if (req.headers.get("origin") !== expected || req.headers.get("sec-fetch-site") === "cross-site")
    throw new Problem("Invalid request origin.", 403, "ORIGIN")
}
export function failure(error: unknown) {
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    return Response.json(
      {
        error: {
          code: "VALIDATION",
          message: issue.path.join(".") + " " + issue.message,
          issues: error.issues,
        },
      },
      { status: 422 },
    )
  }
  if (error instanceof Problem)
    return Response.json(
      { error: { message: error.message, code: error.code } },
      { status: error.status },
    )
  if (error instanceof SyntaxError)
    return Response.json(
      { error: { message: "Invalid request body.", code: "INVALID_JSON" } },
      { status: 400 },
    )
  console.error("Unhandled request error", error instanceof Error ? error.name : "Unknown")
  return Response.json(
    { error: { message: "Could not complete the request. Please retry.", code: "INTERNAL" } },
    { status: 500 },
  )
}
