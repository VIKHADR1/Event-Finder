import { timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"

// Protect the entire hosted demo, including auth endpoints and uploaded media.
// Local development remains open unless the preview password is configured.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/healthz") return NextResponse.next()
  const password = process.env.DEMO_ACCESS_PASSWORD
  if (!password) {
    if (process.env.RENDER && process.env.DEMO_MODE === "true")
      return new Response("Preview is locked.", { status: 503 })
    return NextResponse.next()
  }
  const expected = Buffer.from("Basic " + Buffer.from("campuspulse:" + password).toString("base64"))
  const supplied = Buffer.from(request.headers.get("authorization") ?? "")
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return new Response("CampusPulse preview access required.", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="CampusPulse preview", charset="UTF-8"',
        "Cache-Control": "private, no-store",
      },
    })
  }
  const headers = new Headers(request.headers)
  headers.delete("authorization")
  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Cache-Control", "private, no-store")
  response.headers.set("X-Robots-Tag", "noindex, nofollow")
  return response
}
