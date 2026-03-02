import { readConfig, setUser } from "./config.js";
import { db } from "./lib/db/index.js"
import { posts, feeds, feedFollows } from "./lib/db/schema.js"
import { eq, desc, sql } from "drizzle-orm"; // <-- important

/*
|--------------------------------------------------------------------------
| Database Queries
|--------------------------------------------------------------------------
*/

import { getCurrentUser } from "./lib/db/queries/users"

import {
  getNextFeedToFetch,
  markFeedFetched,
} from "./lib/db/queries/feeds.js";

import {
  createFeed,
  getFeedByUrl,
} from "./lib/db/queries/feeds.js";

import { getFeeds } from "./lib/db/queries/getFeeds.js";

import {
  createUser,
  getUserByName,
  getUsers,
} from "./lib/db/queries/users.js";

import { resetUsers } from "./lib/db/queries/reset.js";

import {
  createFeedFollow,
  getFeedFollowsForUser,
  deleteFeedFollowByUserAndUrl,
} from "./lib/db/queries/feedFollows.js";

import { fetchFeed } from "./lib/rss.js";
import { printFeed } from "./lib/utils.js";

/*
|--------------------------------------------------------------------------
| Types
|--------------------------------------------------------------------------
*/

import type { User } from "./lib/db/schema.js";

type CommandHandler = (
  cmdName: string,
  ...args: string[]
) => Promise<void>;

type UserCommandHandler = (
  cmdName: string,
  user: User,
  ...args: string[]
) => Promise<void>;

type CommandsRegistry = {
  [key: string]: CommandHandler;
};

type MiddlewareLoggedIn = (
  handler: UserCommandHandler
) => CommandHandler;

/*
|--------------------------------------------------------------------------
| Middleware
|--------------------------------------------------------------------------
*/

const middlewareLoggedIn: MiddlewareLoggedIn =
  (handler) =>
  async (cmdName: string, ...args: string[]) => {
    const config = readConfig();

    const user = await getUserByName(config.currentUserName);

    if (!user) {
      console.error("User not logged in.");
      process.exit(1);
    }

    await handler(cmdName, user, ...args);
  };

/*
|--------------------------------------------------------------------------
| Command Handlers
|--------------------------------------------------------------------------
*/

function parseDuration(durationStr: string): number {
  const regex = /^(\d+)(ms|s|m|h)$/;
  const match = durationStr.match(regex);

  if (!match) {
    throw new Error("Invalid duration format.");
  }

  const value = parseInt(match[1]);
  const unit = match[2];

  switch (unit) {
    case "ms":
      return value;
    case "s":
      return value * 1000;
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    default:
      throw new Error("Invalid time unit.");
  }
}


async function handlerUnfollow(
  cmdName: string,
  user: User,
  ...args: string[]
) {
  const url = args[0];

  if (!url) {
    console.error("Usage: unfollow <url>");
    process.exit(1);
  }

  try {
    const feed = await deleteFeedFollowByUserAndUrl(user.id, url);

    console.log("Unfollowed:");
    console.log("Feed:", feed.name);
    console.log("URL:", feed.url);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
}

async function handlerLogin(cmdName: string, ...args: string[]) {
  const username = args[0];

  if (!username) {
    console.error("Username required.");
    process.exit(1);
  }

  const user = await getUserByName(username);

  if (!user) {
    console.error("User does not exist.");
    process.exit(1);
  }

  setUser(user.name);
  console.log(`Logged in as ${user.name}`);

}

async function scrapeFeeds() {
  const feed = await getNextFeedToFetch();

  if (!feed) {
    console.log("No feeds found.");
    return;
  }

  console.log(`Fetching: ${feed.name}`);

  await markFeedFetched(feed.id);

  const rss = await fetchFeed(feed.url);

  if (!rss?.channel?.item) {
    console.log("No posts found in feed.");
    return;
  }

  const items = Array.isArray(rss.channel.item)
    ? rss.channel.item
    : [rss.channel.item];

  for (const item of items) {
  await createPost({
    title: item.title,
    url: item.link,
    description: item.description,
    publishedAt: parsePublishedDate(item.pubDate),
    feedId: feed.id,
  })
 }
}

function parsePublishedDate(dateString?: string): Date | undefined {
  if (!dateString) return undefined

  const date = new Date(dateString)

  if (isNaN(date.getTime())) {
    return undefined
  }

  return date
}

async function handlerBrowse(cmdName: string, ...args: string[]) {
  const user = await getCurrentUser()

  const limit = args[0] ? Number(args[0]) : 2

  const posts = await getPostsForUser(user.id, limit)

  for (const post of posts) {
    console.log(`
${post.title}
${post.url}
Published: ${post.published_at}
`)
  }
}

async function handlerRegister(cmdName: string, ...args: string[]) {
  const username = args[0];

  if (!username) {
    console.error("Username required.");
    process.exit(1);
  }

  const existing = await getUserByName(username);

  if (existing) {
    console.error("User already exists.");
    process.exit(1);
  }

  const user = await createUser(username);

  setUser(user.name);

  console.log("User created:", user.name);
}

/*
|--------------------------------------------------------------------------
| Logged-in Commands
|--------------------------------------------------------------------------
*/

async function handlerAddFeed(
  cmdName: string,
  user: User,
  ...args: string[]
) {
  if (args.length < 2) {
    console.error("Usage: addfeed <name> <url>");
    process.exit(1);
  }

  const [name, url] = args;

  const feed = await createFeed(name, url, user.id);

  const follow = await createFeedFollow(user.id, feed.id);

  console.log("Auto-follow created:");
  console.log("User:", follow?.userName);
  console.log("Feed:", follow?.feedName);

  printFeed(feed, user);
}

async function handlerFollow(
  cmdName: string,
  user: User,
  ...args: string[]
) {
  const url = args[0];

  if (!url) {
    console.error("Usage: follow <url>");
    process.exit(1);
  }

  const feed = await getFeedByUrl(url);

  if (!feed) {
    console.error("Feed not found.");
    process.exit(1);
  }

  const follow = await createFeedFollow(user.id, feed.id);

  console.log("Following:");
  console.log("User:", follow?.userName);
  console.log("Feed:", follow?.feedName);
}

async function handlerFollowing(cmdName: string, user: User) {
  const follows = await getFeedFollowsForUser(user.id);

  for (const f of follows) {
    console.log("*", f.feedName);
  }
}

async function handlerFeeds() {
  const feeds = await getFeeds();

  for (const feed of feeds) {
    console.log("------------");
    console.log("Name:", feed.name);
    console.log("URL:", feed.url);
    console.log("Created By:", feed.userName);
  }
}

async function handlerAgg(cmdName: string, ...args: string[]) {
  const durationStr = args[0];

  if (!durationStr) {
    console.error("Usage: agg <time_between_reqs>");
    process.exit(1);
  }

  const timeBetweenRequests = parseDuration(durationStr);

  console.log(`Collecting feeds every ${durationStr}`);

  await scrapeFeeds().catch(console.error);

  const interval = setInterval(() => {
    scrapeFeeds().catch(console.error);
  }, timeBetweenRequests);

  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => {
      console.log("Shutting down feed aggregator...");
      clearInterval(interval);
      resolve();
    });
  });
}

export async function getPostsForUser(userId: string, limit: number) {
  const result = await db
    .select()
    .from(posts)
    .innerJoin(feeds, eq(posts.feedId, feeds.id))
    .innerJoin(feedFollows, eq(feedFollows.feedId, feeds.id))
    .where(eq(feedFollows.userId, userId))
    .orderBy(desc(posts.publishedAt))
    .limit(limit)

  return result.map(row => row.posts)
}

async function handlerUsers() {
  const users = await getUsers();

  for (const user of users) {
    console.log("*", user.name);
  }
}

async function handlerReset() {
  await resetUsers();
  console.log("Database reset successfully.");
}

/*
|--------------------------------------------------------------------------
| Registry
|--------------------------------------------------------------------------
*/

function registerCommand(
  registry: CommandsRegistry,
  name: string,
  handler: CommandHandler
) {
  registry[name] = handler;
}


async function runCommand(
  registry: CommandsRegistry,
  name: string,
  ...args: string[]
) {
  const handler = registry[name];

  if (!handler) {
    throw new Error(`Unknown command: ${name}`);
  }

  await handler(name, ...args);
}

/*
|--------------------------------------------------------------------------
| Main
|--------------------------------------------------------------------------
*/



async function main() {
  const registry: CommandsRegistry = {};

  registerCommand(registry, "login", handlerLogin);
  registerCommand(registry, "register", handlerRegister);

  registerCommand(
    registry,
    "addfeed",
    middlewareLoggedIn(handlerAddFeed)
  );

  registerCommand(registry, "agg", handlerAgg);
  registerCommand(registry, "browse", handlerBrowse);

  registerCommand(
    registry,
    "follow",
    middlewareLoggedIn(handlerFollow)
  );

  registerCommand(
    registry,
    "unfollow",
    middlewareLoggedIn(handlerUnfollow)
  );

  registerCommand(
    registry,
    "following",
    middlewareLoggedIn(handlerFollowing)
  );

  registerCommand(registry, "feeds", handlerFeeds);
  registerCommand(registry, "users", handlerUsers);
  registerCommand(registry, "reset", handlerReset);

  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error("Not enough arguments.");
    process.exit(1);
  }

  const [cmdName, ...cmdArgs] = args;

  try {
    await runCommand(registry, cmdName, ...cmdArgs);
    process.exit(0);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
}

main();
