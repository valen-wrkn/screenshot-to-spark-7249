import { useRef, useState } from "react";
import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, LoaderCircle, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSkills } from "./context";
import { skillsFor, formatDate } from "./model";
import { betDocumentFileError, betDocumentInput, draftFromDocument } from "./bet-import";
import type { BetDraft } from "./bet-import";
import { readBetDocument } from "./bet-import.functions";
import { docxText } from "./docx-text";
import { bulkFileLimit, bulkRowProblem, matchBetPerson } from "./bet-bulk";
import { betTypeNames, planText } from "./bets-model";

interface ImportRow {
  id: string;
  filename: string;
  text: string;
  personId: string;
  draft: BetDraft | null;
  savedId: string | null;
  error: string;
}

export function BulkBetImport(): ReactElement | null {
  const { viewer } = useSkills();
  const [open, setOpen] = useState(false);
  if (!viewer.admin) {
    return null;
  }
  return (
    <section className="bet-section" aria-label="Carga masiva de Bets">
      <div className="section-heading">
        <div>
          <h2>
            <Upload size={17} className="inline mr-2" />
            ¿Ya tenés los Bets escritos?
          </h2>
          <p>
            Subí los documentos juntos y guardalos como borradores, sin iniciar el seguimiento ni
            enviar Slack.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setOpen(true);
          }}
        >
          Carga masiva
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="bet-dialog"
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>Carga masiva de Bets</DialogTitle>
            <DialogDescription>
              Un documento por persona. Confirmá a quién corresponde, leelos y revisá el resultado
              antes de guardar. Desde Google Docs: Archivo → Descargar → Microsoft Word (.docx).
            </DialogDescription>
          </DialogHeader>
          <BulkBetDocuments />
        </DialogContent>
      </Dialog>
    </section>
  );
}

function BulkBetDocuments(): ReactElement {
  const { people, skills, viewer, viewerId, actor, today, bets, saveBet, saving } = useSkills();
  const read = useServerFn(readBetDocument);
  const fileInput = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Array<ImportRow>>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const eligible = people.filter(
    (person) => person.active && person.id !== viewer.id && person.id !== actor.id,
  );
  const pending = rows.filter((row) => row.savedId === null);
  const ready = pending.filter((row) => row.draft !== null && problem(row) === "");

  function patch(id: string, changes: Partial<ImportRow>): void {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  }
  function problem(row: ImportRow): string {
    return bulkRowProblem(
      row.personId,
      pending.filter((other) => other.id !== row.id).map((other) => other.personId),
      bets,
    );
  }
  async function readFile(file: File): Promise<ImportRow> {
    const invalid = betDocumentFileError(file.name, file.size);
    let text = "";
    let error = invalid ?? "";
    if (invalid === null) {
      try {
        text = /\.docx$/iu.test(file.name)
          ? docxText(new Uint8Array(await file.arrayBuffer()))
          : await file.text();
        const parsed = betDocumentInput.shape.document.safeParse(text);
        if (!parsed.success) {
          error = "El documento está vacío, es demasiado corto o demasiado largo.";
          text = "";
        }
      } catch {
        error = "No pudimos leer este archivo. Descargalo otra vez como Word o texto.";
      }
    }
    return {
      id: crypto.randomUUID(),
      filename: file.name,
      text,
      personId: matchBetPerson(text, file.name, eligible),
      draft: null,
      savedId: null,
      error,
    };
  }
  async function files(selected: Array<File>): Promise<void> {
    if (rows.length + selected.length > bulkFileLimit) {
      setMessage(
        `Podés cargar hasta ${bulkFileLimit} documentos por tanda. Quitá alguno o hacé otra tanda.`,
      );
      return;
    }
    setBusy(true);
    setMessage("");
    const loaded = await Promise.all(selected.map((file) => readFile(file)));
    setRows((current) => [...current, ...loaded]);
    setBusy(false);
  }
  // Sequential requests avoid sending every large document to the model at once.
  async function extractRows(queue: ReadonlyArray<ImportRow>): Promise<void> {
    const row = queue[0];
    if (row === undefined) {
      return;
    }
    const person = eligible.find((item) => item.id === row.personId);
    if (person !== undefined) {
      try {
        patch(row.id, { error: "Leyendo documento…" });
        const output = await read({
          data: {
            viewerId: viewerId === actor.id ? null : viewerId,
            personId: person.id,
            document: row.text,
            consent: true,
          },
        });
        const draft = draftFromDocument(output, {
          personName: person.name,
          today,
          applicable: skillsFor(person, skills).map((skill) => ({
            key: skill.key,
            name: skill.name,
          })),
          skillNames: Object.fromEntries(skills.map((skill) => [skill.key, skill.name])),
        });
        patch(row.id, { draft, error: "" });
      } catch (error) {
        patch(row.id, {
          error:
            error instanceof Error
              ? error.message
              : "No pudimos leer el documento. Podés reintentar.",
        });
      }
    }
    await extractRows(queue.slice(1));
  }
  async function extract(): Promise<void> {
    if (busy || !consent) {
      return;
    }
    setBusy(true);
    setMessage("");
    await extractRows(
      pending.filter((item) => item.draft === null && item.text !== "" && problem(item) === ""),
    );
    setBusy(false);
    setMessage("Lectura terminada. Revisá cada resultado; todavía no se guardó nada.");
  }
  async function saveRows(queue: ReadonlyArray<ImportRow>): Promise<number> {
    const row = queue[0];
    if (row === undefined) {
      return 0;
    }
    const draft = row.draft;
    if (draft === null) {
      return saveRows(queue.slice(1));
    }
    const id = await saveBet({
      kind: "draft",
      personId: row.personId,
      type: draft.type,
      rationale: draft.rationale,
      hardGoals: draft.hardGoals,
      start: draft.start,
      duration: draft.duration,
      goals: draft.goals,
      steps: draft.steps,
      checkins: draft.checkins,
      plan: planText(draft.steps),
      agreements: draft.agreements,
    });
    if (id === null) {
      patch(row.id, {
        error: "No se guardó. Revisá el aviso de la plataforma y reintentá solo este documento.",
      });
    } else {
      // Clear source text after saving; only the extracted draft is persisted.
      patch(row.id, { savedId: id, text: "", error: "" });
    }
    return (id === null ? 0 : 1) + (await saveRows(queue.slice(1)));
  }
  async function save(): Promise<void> {
    if (busy || saving) {
      return;
    }
    setBusy(true);
    setMessage("");
    const saved = await saveRows(ready);
    setBusy(false);
    setMessage(
      `${saved} borradores guardados. No se inició ningún seguimiento ni se enviaron avisos o recordatorios. Los que no se guardaron quedan acá para reintentar.`,
    );
  }
  return (
    <div className="bet-form">
      <input
        ref={fileInput}
        type="file"
        accept=".docx,.txt,.md"
        multiple
        className="sr-only"
        aria-label="Subir documentos de Bets"
        disabled={busy}
        onChange={(event) => {
          void files(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={busy || rows.length >= bulkFileLimit}
        onClick={() => {
          fileInput.current?.click();
        }}
      >
        <Upload size={16} />
        Subir documentos
      </Button>
      <p>
        Hasta {bulkFileLimit} documentos por tanda, de hasta 5 MB cada uno. Los archivos originales
        no se guardan.
      </p>
      {rows.map((row) => {
        const issue = row.savedId === null ? problem(row) : "";
        return (
          <section className="bet-import" key={row.id} aria-label={`Documento ${row.filename}`}>
            <div className="flex items-center gap-2 min-w-0">
              <FileText size={16} className="shrink-0" />
              <strong className="break-all">{row.filename}</strong>
            </div>
            <Select
              value={row.personId}
              disabled={busy || row.savedId !== null}
              onValueChange={(personId) => {
                patch(row.id, { personId, draft: null, error: "" });
              }}
            >
              <SelectTrigger aria-label={`Persona de ${row.filename}`}>
                <SelectValue placeholder="Elegí la persona" />
              </SelectTrigger>
              <SelectContent>
                {eligible.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {person.name} · {person.area}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {issue !== "" && (
              <p role="alert" className="text-destructive">
                {issue}
              </p>
            )}
            {row.error !== "" && (
              <p role="status" className="text-destructive">
                {row.error}
              </p>
            )}
            {row.draft !== null && (
              <details>
                <summary className="cursor-pointer text-primary">
                  Ver información extraída · {betTypeNames[row.draft.type]}
                </summary>
                <div className="grid gap-3 mt-3 text-sm">
                  <p>
                    <strong>Inicio previsto:</strong> {formatDate(row.draft.start)} ·{" "}
                    {row.draft.duration} días
                  </p>
                  <p className="whitespace-pre-wrap">
                    <strong>Por qué es un Bet:</strong> {row.draft.rationale || "Por completar"}
                  </p>
                  <div>
                    <strong>Skills foco</strong>
                    {row.draft.goals.map((goal) => (
                      <p key={goal.skill}>
                        {skills.find((skill) => skill.key === goal.skill)?.name ?? goal.skill}:{" "}
                        {goal.objetivo}
                      </p>
                    ))}
                  </div>
                  <div>
                    <strong>Objetivos del rol</strong>
                    {row.draft.hardGoals.map((goal, index) => (
                      <p key={index}>{goal.objetivo}</p>
                    ))}
                  </div>
                  <div>
                    <strong>Plan de acción</strong>
                    {row.draft.steps.map((step, index) => (
                      <p key={index}>
                        {step.fecha === "" ? "Sin fecha" : formatDate(step.fecha)} · {step.accion}
                      </p>
                    ))}
                  </div>
                  <p>
                    <strong>Check-ins:</strong>{" "}
                    {row.draft.checkins.length === 0
                      ? "Calendario automático al iniciar"
                      : row.draft.checkins.map(formatDate).join(" · ")}
                  </p>
                  <p className="whitespace-pre-wrap">
                    <strong>Acuerdos:</strong> {row.draft.agreements || "Por completar"}
                  </p>
                  {row.draft.notes.map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
              </details>
            )}
            {row.savedId === null ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setRows((current) => current.filter((item) => item.id !== row.id));
                }}
              >
                Quitar documento
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link to="/bets/$id" params={{ id: row.savedId }}>
                  Abrir borrador
                </Link>
              </Button>
            )}
          </section>
        );
      })}
      {pending.length > 0 && (
        <label className="flex items-start gap-3 text-sm">
          <Checkbox
            checked={consent}
            disabled={busy}
            onCheckedChange={(checked) => {
              setConsent(checked === true);
            }}
          />
          <span>
            Tengo autorización para enviar estos documentos al servicio de IA. Los archivos no se
            guardan en la plataforma.
          </span>
        </label>
      )}
      <div className="form-actions">
        <Button
          type="button"
          variant="outline"
          disabled={
            busy ||
            !consent ||
            !pending.some((row) => row.draft === null && row.text !== "" && problem(row) === "")
          }
          onClick={() => {
            void extract();
          }}
        >
          {busy ? (
            <LoaderCircle className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Sparkles size={16} />
          )}
          Leer documentos
        </Button>
        <Button
          type="button"
          disabled={busy || saving || ready.length === 0}
          onClick={() => {
            void save();
          }}
        >
          Guardar como borradores ({ready.length})
        </Button>
      </div>
      {message !== "" && (
        <p role="status" className="info-band">
          {message}
        </p>
      )}
    </div>
  );
}
