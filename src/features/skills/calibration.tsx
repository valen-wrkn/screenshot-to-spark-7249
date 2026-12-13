import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, BadgeCheck, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSkills } from "./context";
import { calibrationPending } from "./model";

// People sees what leaders marked as ready; leaders see what People already calibrated.
export function CalibrationQueue(): ReactElement | null {
  const { viewer, people, savePerson, saving, cycle } = useSkills();
  const pending = calibrationPending(viewer, people);
  if (pending.length === 0) {
    return null;
  }
  const admin = viewer.role === "superadmin";
  return (
    <section className="bet-section" aria-label="Calibración de evaluaciones">
      <div className="section-heading">
        <div>
          <h2>
            <Scale size={16} className="inline mr-2" />
            {admin ? "Listas para calibrar" : "Calibradas en el people review"}
          </h2>
          <p>
            {admin
              ? "Después del people review, marcá como calibradas las personas sobre las que hablaron. Al líder le llega el aviso."
              : "Hacé los ajustes que se definieron y guardá la versión final para tener la conversación 1:1."}
          </p>
        </div>
      </div>
      {pending.map((person) => (
        <div className="bet-reminder" key={person.id}>
          <span>
            <strong>{person.name}</strong>
            {admin && person.leader !== "" ? ` · Líder: ${person.leader}` : ""}
          </span>
          <span className="calibration-actions">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/personas/$id" params={{ id: person.id }}>
                {admin ? "Ver borrador" : "Hacer ajustes"}
                <ArrowUpRight size={14} />
              </Link>
            </Button>
            {admin && (
              <Button
                size="sm"
                disabled={saving || !cycle.open}
                aria-label={`Marcar calibrada la evaluación de ${person.name}`}
                onClick={() => {
                  void savePerson(
                    person.id,
                    { kind: "stage", step: "calibrate" },
                    `Evaluación de ${person.name} calibrada.`,
                  );
                }}
              >
                <BadgeCheck size={14} />
                Marcar calibrada
              </Button>
            )}
          </span>
        </div>
      ))}
    </section>
  );
}
