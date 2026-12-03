import { useRef, useState } from "react";
import type { ReactElement } from "react";
import { FileText, LoaderCircle, Sparkles, Upload, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { transcriptFileError, transcriptInput } from "./feedback-ai";
import type { FeedbackSummary } from "./feedback-ai";

export function FeedbackAssistant({
  analyze,
  apply,
  disabled,
}: {
  analyze: (transcript: string) => Promise<FeedbackSummary>;
  apply: (summary: FeedbackSummary) => boolean;
  disabled: boolean;
}): ReactElement {
  const fileInput = useRef<HTMLInputElement>(null);
  const [transcript, setTranscript] = useState("");
  const [filename, setFilename] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [applied, setApplied] = useState(false);
  const locked = disabled || loading || reading;

  async function readFile(file: File): Promise<void> {
    setError("");
    const invalid = transcriptFileError(file.name, file.size);
    if (invalid !== null) {
      setError(invalid);
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      if (text.length > 180_000 || text.includes("\u0000")) {
        setError("La transcripción es demasiado larga o el archivo no contiene texto válido.");
        return;
      }
      setTranscript(text);
      setFilename(file.name);
      setSummary(null);
      setApplied(false);
    } catch {
      setError("No pudimos leer el archivo. Podés pegar la transcripción.");
    } finally {
      setReading(false);
    }
  }

  async function generate(): Promise<void> {
    if (locked || !consent) {
      return;
    }
    const input = transcriptInput.shape.transcript.safeParse(transcript);
    if (!input.success) {
      setError("Pegá una transcripción de entre 20 y 180.000 caracteres.");
      return;
    }
    setLoading(true);
    setSummary(null);
    setApplied(false);
    setError("");
    try {
      setSummary(await analyze(input.data));
    } catch (error_) {
      setError(
        error_ instanceof Error
          ? error_.message
          : "No pudimos generar el resumen. Tu transcripción sigue disponible.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="border-y border-border py-6 space-y-4"
      aria-label="Resumen de feedback con IA"
    >
      <div className="flex items-center gap-2 text-primary">
        <Sparkles size={18} aria-hidden="true" />
        <h3 className="font-semibold">Resumen de feedback con IA</h3>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.md,.vtt,.srt"
          aria-label="Adjuntar transcripción"
          className="sr-only"
          disabled={locked}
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
          disabled={locked}
          onClick={() => {
            fileInput.current?.click();
          }}
        >
          <Upload /> {reading ? "Leyendo archivo…" : "Adjuntar transcripción"}
        </Button>
        {filename !== "" && (
          <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <FileText size={15} className="shrink-0" />
            <span className="break-all">{filename}</span>
          </span>
        )}
      </div>
      <div>
        <label className="form-label" htmlFor="feedback-transcript">
          Transcripción · Fathom u otra fuente
        </label>
        <Textarea
          id="feedback-transcript"
          placeholder="Pegá la transcripción de la conversación…"
          value={transcript}
          maxLength={180_000}
          rows={6}
          disabled={locked}
          onChange={(event) => {
            setTranscript(event.target.value);
            setFilename("");
            setSummary(null);
            setApplied(false);
            setError("");
          }}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          TXT, MD, VTT o SRT · Máximo 750 KB / 180.000 caracteres
        </p>
      </div>
      <label className="flex items-start gap-3 text-sm text-muted-foreground">
        <Checkbox
          checked={consent}
          disabled={locked}
          onCheckedChange={(checked) => {
            setConsent(checked === true);
          }}
        />
        <span>
          Tengo autorización para enviar esta transcripción al servicio de IA. El archivo original
          no se guarda en la plataforma.
        </span>
      </label>
      <Button
        type="button"
        disabled={locked || !consent || transcript.trim().length < 20}
        onClick={() => {
          void generate();
        }}
      >
        {loading ? (
          <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Sparkles />
        )}
        {loading ? "Analizando conversación…" : "Generar resumen"}
      </Button>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Preparando conclusiones, highlights y acuerdos…
        </p>
      )}
      {error !== "" && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {summary !== null && (
        <div className="space-y-4 border-t border-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Resumen propuesto · Pendiente de revisión</h4>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Descartar resumen"
              title="Descartar resumen"
              disabled={locked}
              onClick={() => {
                setSummary(null);
              }}
            >
              <X />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Puede contener errores. Revisá los acuerdos, responsables y fechas antes de guardarlos.
          </p>
          <div>
            <label className="form-label" htmlFor="ai-conclusions">
              Conclusiones
            </label>
            <Textarea
              id="ai-conclusions"
              value={summary.conclusions}
              maxLength={3000}
              disabled={locked}
              onChange={(event) => {
                setSummary({ ...summary, conclusions: event.target.value });
              }}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="ai-highlights">
              Highlights
            </label>
            <Textarea
              id="ai-highlights"
              value={summary.highlights}
              maxLength={3000}
              disabled={locked}
              onChange={(event) => {
                setSummary({ ...summary, highlights: event.target.value });
              }}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="ai-agreements">
              Acuerdos y próximos pasos
            </label>
            <Textarea
              id="ai-agreements"
              value={summary.agreements}
              maxLength={8000}
              disabled={locked}
              onChange={(event) => {
                setSummary({ ...summary, agreements: event.target.value });
              }}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={locked}
            onClick={() => {
              if (apply(summary)) {
                setSummary(null);
                setApplied(true);
                setError("");
              } else {
                setError(
                  "El registro resultante supera los 10.000 caracteres. Acortá el resumen o las notas existentes.",
                );
              }
            }}
          >
            <Check /> Agregar al registro
          </Button>
        </div>
      )}
      {applied && (
        <p role="status" className="text-sm text-muted-foreground">
          Resumen agregado al borrador. Todavía no está guardado ni compartido.
        </p>
      )}
    </section>
  );
}
