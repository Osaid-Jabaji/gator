import { and } from "drizzle-orm";
import { db } from "../client.js";
import { feedFollows, feeds, users } from "../schema.js";
import { eq } from "drizzle-orm";

export async function deleteFeedFollowByUserAndUrl(
  userId: string,
  feedUrl: string
) {
  // Get the feed by URL first
  const feed = await db
    .select()
    .from(feeds)
    .where(eq(feeds.url, feedUrl))
    .limit(1);

  if (!feed.length) {
    throw new Error("Feed not found.");
  }

  const feedId = feed[0].id;

  await db
    .delete(feedFollows)
    .where(
      and(
        eq(feedFollows.userId, userId),
        eq(feedFollows.feedId, feedId)
      )
    );

  return feed[0];
}

export async function createFeedFollow(
  userId: string,
  feedId: string
) {
  const [result] = await db
    .insert(feedFollows)
    .values({
      userId,
      feedId,
    })
    .returning();

  const follow = await db
    .select({
      followId: feedFollows.id,
      userName: users.name,
      feedName: feeds.name,
    })
    .from(feedFollows)
    .innerJoin(users, eq(feedFollows.userId, users.id))
    .innerJoin(feeds, eq(feedFollows.feedId, feeds.id))
    .where(eq(feedFollows.id, result.id))
    .limit(1);

  return follow[0];
}

export async function getFeedFollowsForUser(userId: string) {
  return await db
    .select({
      followId: feedFollows.id,
      feedName: feeds.name,
      feedUrl: feeds.url,
    })
    .from(feedFollows)
    .innerJoin(feeds, eq(feedFollows.feedId, feeds.id))
    .where(eq(feedFollows.userId, userId));
}
