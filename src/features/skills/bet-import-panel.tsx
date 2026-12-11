import { useRef, useState } from "react";
import type { ReactElement } from "react";
import { FileText, LoaderCircle, Sparkles, Upload } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useSkills } from "./context";
import { skillsFor } from "./model";
import type { Person } from "./model";
import {
  betDocumentFileError,
  betDocumentInput,
  betDocumentLimit,
  draftFromDocument,
} from "./bet-import";
import type { BetDraft } from "./bet-import";
import { readBetDocument } from "./bet-import.functions";
import { docxText } from "./docx-text";

export function BetDocumentImport({
  person,
  onDraft,
}: {
  person: Person;
  onDraft: (draft: BetDraft) => void;
}): ReactElement {
  const { skills, viewerId, actor, today } = useSkills();
  const read = useServerFn(readBetDocument);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [filename, setFilename] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Array<string> | null>(null);

  async function readFile(file: File): Promise<void> {
    setError("");
    const invalid = betDocumentFileError(file.name, file.size);
    if (invalid !== null) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      const content = /\.docx$/iu.test(file.name)
        ? docxText(new Uint8Array(await file.arrayBuffer()))
        : await file.text();
      if (content.trim().length < 40 || content.length > betDocumentLimit) {
        setError(
          "El documento está vacío o es demasiado largo. Pegá solo el texto del Bet de esta persona.",
        );
        return;
      }
      setText(content);
      setFilename(file.name);
      setNotes(null);
    } catch {
      setError("No pudimos leer el archivo. Podés pegar el texto del documento.");
    } finally {
      setBusy(false);
    }
  }

  async function load(): Promise<void> {
    const input = betDocumentInput.shape.document.safeParse(text);
    if (busy || !consent || !input.success) {
      return;
    }
    setBusy(true);
    setError("");
    setNotes(null);
    try {
      const output = await read({
        data: {
          viewerId: viewerId === actor.id ? null : viewerId,
          personId: person.id,
          document: input.data,
          consent: true,
        },
      });
      const draft = draftFromDocument(output, {
        personName: person.name,
        today,
        rated: skillsFor(person, skills)
          .filter((skill) => person.leaderRatings[skill.key] !== undefined)
          .map((skill) => ({ key: skill.key, name: skill.name })),
        skillNames: Object.fromEntries(skills.map((skill) => [skill.key, skill.name])),
      });
      onDraft(draft);
      setNotes(draft.notes);
    } catch (error_) {
      setError(
        error_ instanceof Error
          ? error_.message
          : "No pudimos leer el documento. Podés completar el formulario a mano.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bet-import" aria-label="Cargar desde un documento">
      <div className="flex items-center gap-2 text-primary">
        <Sparkles size={16} aria-hidden="true" />
        <strong>¿Ya tenés el Bet escrito?</strong>
      </div>
      <p>
        Subí el documento o pegá su texto y completamos el formulario por vos. Desde Google Docs:
        Archivo → Descargar → Microsoft Word (.docx).
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          accept=".docx,.txt,.md"
          aria-label="Subir documento del Bet"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) {
              void readFile(file);
            }
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          <Upload size={14} /> Subir documento
        </Button>
        {filename !== "" && (
          <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <FileText size={15} className="shrink-0" />
            <span className="break-all">{filename}</span>
          </span>
        )}
      </div>
      <Textarea
        aria-label="Texto del documento del Bet"
        placeholder="…o pegá acá el texto del documento"
        value={text}
        maxLength={betDocumentLimit}
        rows={4}
        disabled={busy}
        onChange={(event) => {
          setText(event.target.value);
          setFilename("");
          setNotes(null);
          setError("");
        }}
      />
      <label className="flex items-start gap-3 text-sm text-muted-foreground">
        <Checkbox
          checked={consent}
          disabled={busy}
          onCheckedChange={(checked) => {
            setConsent(checked === true);
          }}
        />
        <span>
          Tengo autorización para enviar este documento al servicio de IA. El documento no se guarda
          en la plataforma.
        </span>
      </label>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={busy || !consent || text.trim().length < 40}
        onClick={() => {
          void load();
        }}
      >
        {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
        {busy ? "Leyendo documento…" : "Completar formulario"}
      </Button>
      {error !== "" && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {notes !== null && (
        <div role="status" className="info-band">
          <strong>Formulario completado desde el documento</strong>
          <p>Todavía no se envió nada: revisá cada campo abajo antes de guardar.</p>
          {notes.map((note) => (
            <p key={note}>· {note}</p>
          ))}
        </div>
      )}
    </section>
  );
}
