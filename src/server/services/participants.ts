import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import type {
  EngineKey,
  ParticipantStatus,
  SkillKey,
  SkillRoleMap,
} from "@/lib/constants";
import { db } from "@/server/db";
import { participants, teams, users, type Participant } from "@/server/db/schema";
import {
  DiscordApiError,
  addGuildMemberRole,
  removeGuildMemberRole,
} from "@/server/discord/client";
import { getActiveEvent, type EventContext } from "./events";

export interface ParticipantView {
  id: string;
  userId: string;
  discordId: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  status: ParticipantStatus;
  orderIndex: number;
  availability: string | null;
  timezone: string | null;
  internalNotes: string | null;
  discordTicketUrl: string | null;
  team: { id: string; name: string; color: string } | null;
  /** Derived from the participant's Discord roles, never stored directly. */
  skills: SkillKey[];
  /** Set by hand in the panel; unrelated to Discord. */
  engines: EngineKey[];
}

/** Inverts the skill→role map so a role id resolves to its skill in O(1). */
function skillsFromRoles(
  discordRoleIds: string[] | null,
  skillRoleIds: SkillRoleMap,
): SkillKey[] {
  if (!discordRoleIds?.length) return [];

  const owned = new Set(discordRoleIds);

  return (Object.entries(skillRoleIds) as [SkillKey, string][])
    .filter(([, roleId]) => owned.has(roleId))
    .map(([skill]) => skill);
}

const selection = {
  id: participants.id,
  userId: participants.userId,
  discordId: users.discordId,
  username: users.username,
  globalName: users.globalName,
  nickname: users.nickname,
  avatarUrl: users.avatarUrl,
  status: participants.status,
  orderIndex: participants.orderIndex,
  engines: participants.engines,
  availability: participants.availability,
  timezone: participants.timezone,
  internalNotes: participants.internalNotes,
  discordTicketUrl: participants.discordTicketUrl,
  discordRoleIds: users.discordRoleIds,
  teamId: teams.id,
  teamName: teams.name,
  teamColor: teams.color,
};

interface ParticipantRow {
  id: string;
  userId: string;
  discordId: string;
  username: string;
  globalName: string | null;
  nickname: string | null;
  avatarUrl: string | null;
  status: ParticipantStatus;
  orderIndex: number;
  availability: string | null;
  timezone: string | null;
  internalNotes: string | null;
  engines: EngineKey[];
  discordTicketUrl: string | null;
  discordRoleIds: string[] | null;
  teamId: string | null;
  teamName: string | null;
  teamColor: string | null;
}

function toView(row: ParticipantRow, skillRoleIds: SkillRoleMap): ParticipantView {
  return {
    id: row.id,
    userId: row.userId,
    discordId: row.discordId,
    name: row.nickname ?? row.globalName ?? row.username,
    username: row.username,
    avatarUrl: row.avatarUrl,
    status: row.status,
    orderIndex: row.orderIndex,
    availability: row.availability,
    timezone: row.timezone,
    internalNotes: row.internalNotes,
    discordTicketUrl: row.discordTicketUrl,
    team:
      row.teamId && row.teamName && row.teamColor
        ? { id: row.teamId, name: row.teamName, color: row.teamColor }
        : null,
    skills: skillsFromRoles(row.discordRoleIds, skillRoleIds),
    engines: row.engines,
  };
}

export async function listParticipants(
  eventId: string,
): Promise<ParticipantView[]> {
  const rows = await db
    .select(selection)
    .from(participants)
    .innerJoin(users, eq(participants.userId, users.id))
    .leftJoin(teams, eq(participants.teamId, teams.id))
    .where(eq(participants.eventId, eventId))
    .orderBy(asc(teams.orderIndex), asc(participants.orderIndex), asc(users.username));

  const { settings } = await getActiveEvent();
  return rows.map((row) => toView(row, settings.skillRoleIds));
}

export async function getParticipant(
  eventId: string,
  participantId: string,
): Promise<ParticipantView | null> {
  const [row] = await db
    .select(selection)
    .from(participants)
    .innerJoin(users, eq(participants.userId, users.id))
    .leftJoin(teams, eq(participants.teamId, teams.id))
    .where(
      and(eq(participants.eventId, eventId), eq(participants.id, participantId)),
    )
    .limit(1);

  if (!row) return null;

  const { settings } = await getActiveEvent();
  return toView(row, settings.skillRoleIds);
}

export async function listParticipantsByTeam(
  eventId: string,
  teamIds: string[],
): Promise<Map<string, ParticipantView[]>> {
  const grouped = new Map<string, ParticipantView[]>();
  if (!teamIds.length) return grouped;

  const rows = await db
    .select(selection)
    .from(participants)
    .innerJoin(users, eq(participants.userId, users.id))
    .leftJoin(teams, eq(participants.teamId, teams.id))
    .where(
      and(
        eq(participants.eventId, eventId),
        inArray(participants.teamId, teamIds),
      ),
    )
    .orderBy(asc(participants.orderIndex));

  const { settings } = await getActiveEvent();

  for (const row of rows) {
    const view = toView(row, settings.skillRoleIds);
    if (!view.team) continue;
    const bucket = grouped.get(view.team.id) ?? [];
    bucket.push(view);
    grouped.set(view.team.id, bucket);
  }

  return grouped;
}

export async function updateParticipant(
  eventId: string,
  participantId: string,
  values: Partial<
    Pick<
      Participant,
      | "teamId"
      | "status"
      | "orderIndex"
      | "engines"
      | "availability"
      | "timezone"
      | "internalNotes"
      | "discordTicketUrl"
    >
  >,
): Promise<void> {
  await db
    .update(participants)
    .set({ ...values, updatedAt: new Date() })
    .where(
      and(eq(participants.eventId, eventId), eq(participants.id, participantId)),
    );
}

/**
 * Grants or revokes a category by changing the member's real Discord role and
 * mirroring it locally. Returns `false` when there was nothing to change.
 */
export async function setParticipantSkill(
  { event, settings }: EventContext,
  participantId: string,
  skill: SkillKey,
  enabled: boolean,
): Promise<boolean> {
  const roleId = settings.skillRoleIds[skill];
  if (!roleId) {
    throw new Error(
      "Esta categoría no tiene un rol de Discord vinculado. Configúralo en Ajustes.",
    );
  }

  const [row] = await db
    .select({
      userId: users.id,
      discordId: users.discordId,
      discordRoleIds: users.discordRoleIds,
    })
    .from(participants)
    .innerJoin(users, eq(participants.userId, users.id))
    .where(
      and(eq(participants.eventId, event.id), eq(participants.id, participantId)),
    )
    .limit(1);

  if (!row) throw new Error("No se encontró el participante.");
  if (row.discordRoleIds.includes(roleId) === enabled) return false;

  try {
    const change = enabled ? addGuildMemberRole : removeGuildMemberRole;
    await change(event.discordGuildId, row.discordId, roleId);
  } catch (error) {
    if (error instanceof DiscordApiError && error.status === 403) {
      throw new Error(
        "Discord ha rechazado el cambio: el rol del bot debe estar por encima del rol de la categoría en la lista de roles del servidor.",
      );
    }
    throw error;
  }

  await db
    .update(users)
    .set({
      discordRoleIds: enabled
        ? [...row.discordRoleIds, roleId]
        : row.discordRoleIds.filter((id) => id !== roleId),
      updatedAt: new Date(),
    })
    .where(eq(users.id, row.userId));

  return true;
}

/** Next position at the end of a team's rotation. */
export async function nextOrderIndex(teamId: string | null): Promise<number> {
  if (!teamId) return 0;

  const rows = await db
    .select({ orderIndex: participants.orderIndex })
    .from(participants)
    .where(eq(participants.teamId, teamId));

  return rows.reduce((max, row) => Math.max(max, row.orderIndex), -1) + 1;
}
