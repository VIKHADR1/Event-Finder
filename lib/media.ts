import { randomUUID } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { maxBytes, mediaSchema } from "./validation"
import { Problem } from "./domain"
import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { covers } from "@/db/schema"

const Bucket = process.env.S3_BUCKET
const databaseStorage = process.env.COVER_STORAGE === "postgres"
const store = Bucket
  ? new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || undefined,
      requestChecksumCalculation: "WHEN_REQUIRED",
    })
  : null
const root = process.env.LOCAL_STORAGE_PATH || join(process.cwd(), ".uploads")
const staging = (user: string, id: string) => "staging/" + user + "/" + id
const file = (user: string, id: string) => user + "_" + id + ".webp"

export async function prepare(user: string, type: string, size: number) {
  const id = randomUUID()
  if (!store) return { id }
  const url = await getSignedUrl(
    store,
    new PutObjectCommand({ Bucket, Key: staging(user, id), ContentType: type, ContentLength: size }),
    { expiresIn: 180, signableHeaders: new Set(["content-type", "content-length"]) },
  )
  return { id, url }
}
export async function finalize(user: string, id: string, type: string, size: number, body?: Buffer) {
  let input = body
  if (store) {
    const result = await store.send(
      new GetObjectCommand({ Bucket, Key: staging(user, id), Range: "bytes=0-" + maxBytes }),
    )
    if (result.ContentType !== type || result.ContentLength !== size)
      throw new Problem("File does not match the upload request.")
    input = Buffer.from(await result.Body!.transformToByteArray())
  }
  if (!input || input.length !== size || !mediaSchema.safeParse({ type, size }).success)
    throw new Problem("Choose a JPEG, PNG or WebP up to 5 MB.")
  let image: Buffer
  try {
    const pipeline = sharp(input, { limitInputPixels: 25000000 })
    const info = await pipeline.metadata()
    if ("image/" + info.format !== type) throw new Error()
    image = await pipeline
      .rotate()
      .resize({ width: 1800, withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer()
  } catch {
    throw new Problem("This image is invalid or exceeds 25 megapixels.")
  }
  const name = file(user, id)
  if (store) {
    await store.send(
      new PutObjectCommand({
        Bucket,
        Key: "covers/" + name,
        Body: image,
        ContentType: "image/webp",
        IfNoneMatch: "*",
      }),
    )
    await store.send(new DeleteObjectCommand({ Bucket, Key: staging(user, id) }))
  } else if (databaseStorage) {
    await db.insert(covers).values({ id, ownerId: user, webp: image })
  } else {
    await mkdir(root, { recursive: true })
    await writeFile(join(root, name), image, { flag: "wx" })
  }
}
export async function readCover(user: string, id: string) {
  const name = file(user, id)
  if (store) {
    const result = await store.send(new GetObjectCommand({ Bucket, Key: "covers/" + name }))
    return result.Body!.transformToByteArray()
  }
  if (databaseStorage) {
    const [cover] = await db
      .select({ webp: covers.webp })
      .from(covers)
      .where(and(eq(covers.id, id), eq(covers.ownerId, user)))
    if (!cover) throw new Problem("Cover not found.", 404)
    return cover.webp
  }
  return readFile(join(root, name))
}
export const remoteStorage = Boolean(store)
