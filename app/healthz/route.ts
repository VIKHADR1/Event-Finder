// Render polls this route frequently. Keep it independent of Neon's idle timer.
export function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
}
