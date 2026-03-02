import type { Feed } from "./db/schema.js";
import type { User } from "./db/schema.js";

export function printFeed(feed: Feed, user: User) {
  console.log("Feed created successfully!");
  console.log("ID:", feed.id);
  console.log("Name:", feed.name);
  console.log("URL:", feed.url);
  console.log("User:", user.name);
  console.log("Created At:", feed.createdAt);
}
