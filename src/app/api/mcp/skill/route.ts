import { auth } from "@/server/auth";
import { isStaffRole } from "@/server/auth/roles";
import { authenticateMcp } from "@/server/mcp/auth";
import { buildSkill } from "@/server/mcp/skill";
import { getActiveEvent } from "@/server/services/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The skill file, for the panel's download link and for Claude's own setup. */
export async function GET(request: Request) {
  if (request.headers.has("authorization")) {
    const result = await authenticateMcp(request);
    if ("denied" in result) return result.denied;
  } else {
    const session = await auth();
    if (!session?.user || !isStaffRole(session.user.role)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  const { settings } = await getActiveEvent();
  return new Response(buildSkill(settings.assistantNotes), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": 'attachment; filename="SKILL.md"',
      "Cache-Control": "no-store",
    },
  });
}
