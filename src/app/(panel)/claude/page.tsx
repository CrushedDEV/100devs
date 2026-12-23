import type { Metadata } from "next";
import { Download } from "lucide-react";

import { ConnectClaude } from "@/components/claude/connect-claude";
import { CopyButton } from "@/components/claude/copy-button";
import { NotesForm } from "@/components/claude/notes-form";
import { TokenList } from "@/components/claude/token-list";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatRelative } from "@/lib/format";
import { requireStaff } from "@/server/auth/guard";
import { buildSkill } from "@/server/mcp/skill";
import { getActiveEvent } from "@/server/services/events";
import { listMcpTokens } from "@/server/services/mcp-tokens";

export const metadata: Metadata = { title: "Claude" };
export const dynamic = "force-dynamic";

export default async function ClaudePage() {
  const session = await requireStaff();
  const isAdmin = session.user.role === "admin";
  const [{ settings }, tokens] = await Promise.all([
    getActiveEvent(),
    listMcpTokens(isAdmin ? undefined : session.user.id),
  ]);
  const skill = buildSkill(settings.assistantNotes);

  return (
    <>
      <PageHeader
        title="Organizar con Claude"
        description="Conecta tu Claude Code al panel para revisar tickets, mover turnos y registrar entregas hablando con él."
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Conectar tu Claude</CardTitle>
            </CardHeader>
            <CardContent>
              <ConnectClaude />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Normas del evento</CardTitle>
              <CardDescription>
                Se añaden a la skill de todo el equipo. Solo las ve la organización.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <NotesForm notes={settings.assistantNotes} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>La skill</CardTitle>
              <CardDescription>
                Le explica a Claude cómo se organiza el evento. El mensaje de conexión
                ya la instala. Para ponerla a mano, guárdala en{" "}
                <code className="text-xs">~/.claude/skills/100devs/SKILL.md</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <pre
                tabIndex={0}
                aria-label="Contenido de la skill"
                className="max-h-80 overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap"
              >
                {skill}
              </pre>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={skill} label="Copiar skill" />
                <Button asChild size="sm" variant="outline">
                  {/* A plain link: the route streams a file download. */}
                  <a href="/api/mcp/skill" download="SKILL.md">
                    <Download className="size-3.5" />
                    Descargar
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{isAdmin ? "Conexiones" : "Tus conexiones"}</CardTitle>
            </CardHeader>
            <CardContent>
              <TokenList
                tokens={tokens.map((token) => ({
                  id: token.id,
                  name: token.name,
                  owner: isAdmin ? token.ownerName : null,
                  usage: token.lastUsedAt
                    ? `usada ${formatRelative(token.lastUsedAt)}`
                    : "sin usar",
                }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lo que Claude puede tocar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                Equipos, participantes, turnos, entregas y ajustes del evento. Cada
                cambio sale en el Timeline con tu nombre.
              </p>
              <p>
                No envía mensajes por Discord ni cambia quién entra al panel. Los tickets
                solo los lee.
              </p>
              <p>Si pierdes el rol de staff, tus conexiones dejan de funcionar.</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
