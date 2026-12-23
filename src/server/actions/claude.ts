"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { updateEventSettings } from "@/server/services/events";
import { createMcpToken, deleteMcpToken } from "@/server/services/mcp-tokens";

import { fail, ok, runAction, type ActionState } from "./shared";

/** Issues a personal token. It is returned once and never stored in clear. */
export async function createMcpTokenAction(input: {
  name: string;
}): Promise<ActionState<{ token: string }>> {
  return runAction(
    z.object({
      name: z.string().trim().min(1, "Ponle un nombre").max(60, "Máximo 60 caracteres"),
    }),
    input,
    async ({ name }, context) => {
      const token = await createMcpToken(context.actorUserId, name);
      revalidatePath("/claude");
      return ok({ token }, "Conexión creada.");
    },
  );
}

/** Organisers revoke their own tokens; administrators, anyone's. */
export async function deleteMcpTokenAction(id: string): Promise<ActionState> {
  return runAction(z.object({ id: z.string().uuid() }), { id }, async (values, context) => {
    const isAdmin = context.session.user.role === "admin";
    const deleted = await deleteMcpToken(
      values.id,
      isAdmin ? undefined : context.actorUserId,
    );
    if (!deleted) return fail("No se encontró la conexión.");

    revalidatePath("/claude");
    return ok(undefined, "Conexión revocada.");
  });
}

export async function updateAssistantNotesAction(
  _prev: ActionState | undefined,
  formData: FormData,
): Promise<ActionState> {
  return runAction(
    z.object({ notes: z.string().trim().max(10_000, "Máximo 10.000 caracteres") }),
    Object.fromEntries(formData),
    async ({ notes }, context) => {
      await updateEventSettings(context.event.id, { assistantNotes: notes || null });
      revalidatePath("/claude");
      return ok(undefined, "Normas guardadas.");
    },
  );
}
