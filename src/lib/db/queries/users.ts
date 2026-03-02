import { db } from "../client.js"
import { users } from "../schema.js";
import { eq } from "drizzle-orm";
import { readConfig } from "../../../config.js";

export async function getCurrentUser() {
  const config = readConfig()
  if (!config.currentUserName) return undefined

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.name, config.currentUserName))
    .limit(1)

  return user
}

export async function createUser(name: string) {
  const [user] = await db
    .insert(users)
    .values({ name })
    .returning();

  return user;
}

export async function getUserByName(name: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.name, name));

  return user;
}

export async function getUsers() {
  return await db.select().from(users);
}

