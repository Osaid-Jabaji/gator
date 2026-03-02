import { db } from "../client.js";
import { users } from "../schema.js";

export async function resetUsers(): Promise<void> {
  await db.delete(users);
}
