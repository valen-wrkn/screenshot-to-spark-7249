import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cycleStepNames, nextStepName, stepBreakdown } from "./model";
import type { Person } from "./model";
import { Avatar } from "./shared";

function PersonList({
  title,
  people,
}: {
  title: string;
  people: ReadonlyArray<Person>;
}): ReactElement | null {
  if (people.length === 0) {
    return null;
  }
  return (
    <section className="cycle-detail-group" aria-label={title}>
      <h3>
        {title} · {people.length}
      </h3>
      <ul>
        {people.map((person) => (
          <li key={person.id}>
            <Link
              to="/personas/$id"
              params={{ id: person.id }}
              className="cycle-detail-person"
              aria-label={`Abrir ficha de ${person.name}`}
            >
              <Avatar person={person} />
              <div>
                <strong>{person.name}</strong>
                <span>{person.job}</span>
                <span>{nextStepName(person)}</span>
              </div>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CycleDetail({
  leader,
  team,
  step,
  onClose,
}: {
  leader: Person;
  team: ReadonlyArray<Person>;
  step: number;
  onClose: () => void;
}): ReactElement {
  const { done, pending } = stepBreakdown(team, step);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent className="cycle-detail">
        <DialogHeader>
          <DialogTitle>{cycleStepNames[step] ?? "Paso del ciclo"}</DialogTitle>
          <DialogDescription>
            Equipo de {leader.name} · {done.length} de {team.length} completaron este paso. Tocá una
            persona para abrir su ficha.
          </DialogDescription>
        </DialogHeader>
        <div className="cycle-detail-body">
          <PersonList title="Pendientes" people={pending} />
          <PersonList title="Completaron" people={done} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
