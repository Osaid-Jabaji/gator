import { db } from "../client.js";
import { users } from "../schema.js";

export async function getUsers() {
  return await db.select().from(users);
}
