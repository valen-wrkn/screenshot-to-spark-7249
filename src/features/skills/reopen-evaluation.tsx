import { useState } from "react";
import type { ReactElement } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ReopenEvaluationButton({
  personName,
  disabled,
  onReopen,
}: {
  personName: string;
  disabled: boolean;
  onReopen: () => Promise<boolean>;
}): ReactElement {
  const [open, setOpen] = useState(false);
  async function confirm(): Promise<void> {
    const saved = await onReopen();
    if (saved) {
      setOpen(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
        }}
      >
        <RotateCcw />
        Reabrir evaluación
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Reabrir la evaluación de {personName}?</DialogTitle>
            <DialogDescription>
              Se conservan las calificaciones, las evidencias y la conversación. El líder podrá
              corregir la evaluación y guardar nuevamente la versión final, sin repetir la
              calibración. La conversación 1:1 queda bloqueada hasta guardar esa versión final. No
              se envía ningún mensaje a Slack al reabrir.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Si la devolución ya estaba compartida, seguirá visible para la persona. Reabrir no
            retira los mensajes que ya recibió.
          </p>
          <div className="confirmation-actions">
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              disabled={disabled}
              onClick={() => {
                void confirm();
              }}
            >
              Confirmar reapertura
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
