import { z } from "zod"
import { current } from "@/auth"
import { checkOrigin, failure } from "@/lib/http"
import { finalize, readCover, remoteStorage } from "@/lib/media"
import { Problem } from "@/lib/domain"
import { rateLimit } from "@/lib/limits"
import { mediaSchema } from "@/lib/validation"

type Context = { params: Promise<{ user: string; id: string }> }
const paramsSchema = z.object({ user: z.uuid(), id: z.uuid() })
export async function POST(req: Request, ctx: Context) {
  try {
    checkOrigin(req)
    const { user, id } = paramsSchema.parse(await ctx.params)
    if ((await current())?.id !== user) throw new Problem("Sign in to upload.", 403)
    await rateLimit("upload", user, 15)
    const { type, size } = mediaSchema.parse({
      type: req.headers.get("x-file-type"),
      size: Number(req.headers.get("x-file-size")),
    })
    if (!remoteStorage && Number(req.headers.get("content-length")) !== size)
      throw new Problem("Invalid upload size.")
    await finalize(
      user,
      id,
      type,
      size,
      remoteStorage ? undefined : Buffer.from(await req.arrayBuffer()),
    )
    return Response.json({ id })
  } catch (e) {
    return failure(e)
  }
}
export async function GET(_req: Request, ctx: Context) {
  try {
    const { user, id } = paramsSchema.parse(await ctx.params)
    const image = await readCover(user, id)
    return new Response(new Uint8Array(image), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
