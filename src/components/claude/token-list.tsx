"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { deleteMcpTokenAction } from "@/server/actions/claude";

interface TokenItem {
  id: string;
  name: string;
  /** Shown to administrators, who see everyone's connections. */
  owner: string | null;
  usage: string;
}

export function TokenList({ tokens }: { tokens: TokenItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /** The token whose button is waiting for a second click. */
  const [confirming, setConfirming] = useState<string | null>(null);

  const revoke = (token: TokenItem) => {
    if (confirming !== token.id) return setConfirming(token.id);
    setConfirming(null);

    startTransition(async () => {
      const result = await deleteMcpTokenAction(token.id);
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.message ?? "No se pudo revocar");
      }
    });
  };

  if (!tokens.length) {
    return (
      <p className="text-sm text-muted-foreground">Todavía no hay ninguna conexión.</p>
    );
  }

  return (
    <ul className="divide-y divide-border/70">
      {tokens.map((token) => (
        <li key={token.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{token.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {token.owner ? `${token.owner} · ` : ""}
              {token.usage}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant={confirming === token.id ? "destructive" : "ghost"}
            disabled={isPending}
            aria-label={
              confirming === token.id
                ? `Confirmar: revocar ${token.name}`
                : `Revocar ${token.name}`
            }
            onBlur={() => setConfirming(null)}
            onClick={() => revoke(token)}
          >
            {confirming === token.id ? "¿Seguro?" : "Revocar"}
          </Button>
        </li>
      ))}
    </ul>
  );
}
