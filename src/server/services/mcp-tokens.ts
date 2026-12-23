import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

import { db } from "@/server/db";
import { mcpTokens, users } from "@/server/db/schema";

export interface McpTokenView {
  id: string;
  name: string;
  userId: string;
  ownerName: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** Tokens are 256 random bits, so a plain fast hash is enough. */
export const hashMcpToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Returns the token itself, which cannot be read again afterwards. */
export async function createMcpToken(userId: string, name: string): Promise<string> {
  const token = `100devs_${randomBytes(32).toString("base64url")}`;
  await db.insert(mcpTokens).values({ userId, name, tokenHash: hashMcpToken(token) });
  return token;
}

/** Tokens of one organiser, or everyone's when `userId` is omitted. */
export async function listMcpTokens(userId?: string): Promise<McpTokenView[]> {
  const rows = await db
    .select({
      id: mcpTokens.id,
      name: mcpTokens.name,
      userId: mcpTokens.userId,
      username: users.username,
      globalName: users.globalName,
      nickname: users.nickname,
      createdAt: mcpTokens.createdAt,
      lastUsedAt: mcpTokens.lastUsedAt,
    })
    .from(mcpTokens)
    .innerJoin(users, eq(mcpTokens.userId, users.id))
    .where(userId ? eq(mcpTokens.userId, userId) : undefined)
    .orderBy(desc(mcpTokens.createdAt));

  return rows.map(({ username, globalName, nickname, ...row }) => ({
    ...row,
    ownerName: nickname ?? globalName ?? username,
  }));
}

/** With `userId`, only deletes the token if it belongs to that person. */
export async function deleteMcpToken(id: string, userId?: string): Promise<boolean> {
  const deleted = await db
    .delete(mcpTokens)
    .where(
      and(eq(mcpTokens.id, id), userId ? eq(mcpTokens.userId, userId) : undefined),
    )
    .returning({ id: mcpTokens.id });
  return deleted.length > 0;
}
