"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { updateAssistantNotesAction } from "@/server/actions/claude";

export function NotesForm({ notes }: { notes: string | null }) {
  const { run, isPending, errors } = useServerAction(updateAssistantNotesAction);

  return (
    <form
      // Not `action`: React would reset the textarea to its old value on submit.
      onSubmit={(event) => {
        event.preventDefault();
        run(new FormData(event.currentTarget));
      }}
      className="space-y-3"
    >
      <Label htmlFor="assistant-notes" className="sr-only">
        Normas para Claude
      </Label>
      <Textarea
        id="assistant-notes"
        name="notes"
        defaultValue={notes ?? ""}
        className="min-h-40"
        maxLength={10_000}
        placeholder="Tono de los mensajes, plazos para contestar, cosas que no hay que contar a los participantes…"
        aria-describedby="assistant-notes-help"
      />
      {errors?.notes && <p className="text-xs text-destructive">{errors.notes[0]}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="assistant-notes-help" className="text-xs text-muted-foreground">
          Quien ya la tenga instalada debe volver a descargarla para recibir los cambios.
        </p>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Guardando…" : "Guardar normas"}
        </Button>
      </div>
    </form>
  );
}
