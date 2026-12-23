"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createMcpTokenAction } from "@/server/actions/claude";

import { CopyButton } from "./copy-button";

function buildPrompt(origin: string, token: string): string {
  const endpoint = `${origin}/api/mcp`;
  return `Conecta este Claude Code con el panel de organización de 100 Devs. Soy organizador y este token es mío. Sigue estos pasos:

1. Añade el servidor MCP para todos mis proyectos:
   claude mcp add --transport http --scope user 100devs ${endpoint} --header "Authorization: Bearer ${token}"
   Si ya existe uno llamado 100devs, quítalo antes con: claude mcp remove --scope user 100devs
   Si el comando "claude" no está disponible, añádelo a "mcpServers" en ~/.claude.json sin tocar lo demás:
   "100devs": { "type": "http", "url": "${endpoint}", "headers": { "Authorization": "Bearer ${token}" } }

2. Instala la skill: descarga ${endpoint}/skill con la misma cabecera Authorization y guárdala en ~/.claude/skills/100devs/SKILL.md, creando la carpeta si hace falta.

3. Comprueba que funciona con: claude mcp list

El token es una contraseña: no lo repitas en tus respuestas ni lo guardes en ningún otro archivo. Al terminar, dime si ha ido bien y recuérdame que abra una sesión nueva para usarlo.`;
}

export function ConnectClaude() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [prompt, setPrompt] = useState<string | null>(null);

  const create = (formData: FormData) => {
    startTransition(async () => {
      const result = await createMcpTokenAction({ name: String(formData.get("name")) });

      if (result.ok && result.data) {
        setPrompt(buildPrompt(window.location.origin, result.data.token));
        router.refresh();
      } else {
        toast.error(result.errors?.name?.[0] ?? result.message ?? "No se pudo crear");
      }
    });
  };

  if (prompt) {
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Pega este mensaje en Claude Code. Lleva tu token dentro y{" "}
          <strong className="font-medium">no se volverá a mostrar</strong>, así que
          cópialo ahora y no se lo pases a nadie.
        </p>
        <pre
          tabIndex={0}
          aria-label="Mensaje para Claude"
          className="max-h-80 overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap"
        >
          {prompt}
        </pre>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={prompt} label="Copiar mensaje" />
          <Button type="button" size="sm" variant="ghost" onClick={() => setPrompt(null)}>
            Ya lo he copiado
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={create} className="space-y-4">
      <p className="max-w-prose text-sm text-muted-foreground">
        Al crear la conexión sale un mensaje. Pégalo en Claude Code y él mismo
        instala el acceso al panel y la skill. Después abre una sesión nueva y
        pídele, por ejemplo, «ponme al día con el evento».
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="token-name">¿En qué ordenador lo vas a usar?</Label>
          <Input
            id="token-name"
            name="name"
            placeholder="Portátil de casa"
            maxLength={60}
            autoComplete="off"
            required
          />
        </div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creando…" : "Crear conexión"}
        </Button>
      </div>
    </form>
  );
}
