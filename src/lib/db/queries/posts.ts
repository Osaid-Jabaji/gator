import { db } from "../client.js"
import { randomUUID } from "crypto"
import { posts, feeds, feedFollows } from "../schema.js"
import { eq } from "drizzle-orm";

export async function createPost({
  title,
  url,
  description,
  publishedAt,
  feedId,
}: {
  title: string
  url: string
  description?: string
  publishedAt?: Date
  feedId: string
}) {

  try {
  const [result] = await db
    .insert(posts)
    .values({
      id: randomUUID(),
      title,
      url,
      description: description ?? null,
      publishedAt: publishedAt ?? null,
      feedId,
    })
    .returning()

  return result
} catch (err: any) {
  // Ignore duplicate URL errors
  if (err.code === "23505") {
    return null
  }

  throw err
}

}
