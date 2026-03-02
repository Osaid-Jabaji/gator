import { db } from "../client.js";
import { feeds } from "../schema.js";
import { users } from "../schema.js";
import { eq } from "drizzle-orm";

export async function getFeeds() {
  return await db
    .select({
      id: feeds.id,
      name: feeds.name,
      url: feeds.url,
      userName: users.name,
    })
    .from(feeds)
    .innerJoin(users, eq(feeds.userId, users.id));
}
