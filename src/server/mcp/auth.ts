import "server-only";

import { subHours } from "date-fns";
import { eq } from "drizzle-orm";

import { isStaffRole, resolveAppRole } from "@/server/auth/roles";
import { db } from "@/server/db";
import { mcpTokens, users, type User } from "@/server/db/schema";
import { tryFetchGuildMember } from "@/server/discord/client";
import { getActiveEvent } from "@/server/services/events";
import { hashMcpToken } from "@/server/services/mcp-tokens";

/** Same lifetime as a panel session: roles are never trusted for longer. */
const ROLE_MAX_AGE_HOURS = 12;

/**
 * Tokens outlive sessions, so the stored role is re-read from Discord when it
 * gets old. Otherwise someone removed from the staff would keep their access
 * until the next sync.
 */
async function isStillStaff(user: User): Promise<boolean> {
  if (!isStaffRole(user.role)) return false;

  const now = new Date();
  if (user.lastSyncedAt && user.lastSyncedAt > subHours(now, ROLE_MAX_AGE_HOURS)) {
    return true;
  }

  const { event, settings } = await getActiveEvent();
  const member = await tryFetchGuildMember(event.discordGuildId, user.discordId);
  const role = member ? resolveAppRole(member.roles, settings) : null;

  await db
    .update(users)
    .set({
      role: role ?? "participant",
      ...(member ? { discordRoleIds: member.roles } : {}),
      isGuildMember: !!member,
      lastSyncedAt: now,
      updatedAt: now,
    })
    .where(eq(users.id, user.id));

  return isStaffRole(role);
}

/** Resolves the bearer token to a staff member, or to the error response. */
export async function authenticateMcp(
  request: Request,
): Promise<{ userId: string } | { denied: Response }> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];

  if (token) {
    const [row] = await db
      .select({ tokenId: mcpTokens.id, user: users })
      .from(mcpTokens)
      .innerJoin(users, eq(mcpTokens.userId, users.id))
      .where(eq(mcpTokens.tokenHash, hashMcpToken(token)))
      .limit(1);

    if (row && (await isStillStaff(row.user))) {
      await db
        .update(mcpTokens)
        .set({ lastUsedAt: new Date() })
        .where(eq(mcpTokens.id, row.tokenId));
      return { userId: row.user.id };
    }
  }

  return {
    denied: Response.json(
      { error: "unauthorized" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    ),
  };
}
