import { ArrowUpRight, Check, LockKeyhole } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { initials, visibleTalent, cycleSteps, cycleStepNames } from "./model";
import type { Person, Rating } from "./model";
import { useSkills } from "./context";

export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}): ReactElement {
  return (
    <div className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Avatar({
  person,
  large = false,
}: {
  person: Person;
  large?: boolean;
}): ReactElement {
  return (
    <span
      className={`person-avatar avatar-${person.area === "Ventas" ? "sales" : person.area === "Producto & Tech" ? "product" : "other"}${large ? " avatar-large" : ""}`}
    >
      {initials(person.name)}
    </span>
  );
}

export function RatingBadge({ rating }: { rating: Rating | undefined }): ReactElement {
  return rating === undefined ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <span className={`rating-badge rating-${rating}`}>{rating}</span>
  );
}

export function TalentBadge({ person }: { person: Person }): ReactElement | null {
  const { viewer, talentEnabled } = useSkills();
  if (!visibleTalent(viewer, person, talentEnabled) || person.talent === "") {
    return null;
  }
  return (
    <span className={`talent-badge talent-${person.talent}`}>
      {person.talent === "top" ? "Top Talent" : "Bet"}
    </span>
  );
}

export function StepProgress({ person }: { person: Person }): ReactElement {
  const { skills } = useSkills();
  const steps = cycleSteps(person, skills);
  return (
    <div className="step-progress">
      <div
        className="step-bars"
        aria-label={`${steps.filter(Boolean).length} de ${steps.length} pasos completos`}
      >
        {steps.map((done, index) => (
          <span key={index} className={done ? "complete" : ""} />
        ))}
      </div>
      <span>
        {steps.filter(Boolean).length} de {steps.length}
      </span>
    </div>
  );
}

export function PeopleTable({
  people,
  showLeader = false,
}: {
  people: Array<Person>;
  showLeader?: boolean;
}): ReactElement {
  const { viewer, talentEnabled } = useSkills();
  const showTalent = people.some((person) => visibleTalent(viewer, person, talentEnabled));
  return (
    <div className="table-scroll">
      <table className="people-table">
        <thead>
          <tr>
            <th>Persona</th>
            <th>Área</th>
            <th>Nivel</th>
            {showLeader && <th>Líder</th>}
            <th>Avance del ciclo</th>
            {showTalent && <th>Talento</th>}
            <th>
              <span className="sr-only">Abrir ficha</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {people.map((person) => (
            <tr key={person.id}>
              <td>
                <Link to="/personas/$id" params={{ id: person.id }} className="person-cell">
                  <Avatar person={person} />
                  <div>
                    <strong>{person.name}</strong>
                    <span>
                      {person.job}
                      {!person.active && " · De baja"}
                    </span>
                  </div>
                </Link>
              </td>
              <td>{person.area}</td>
              <td>
                <span className="level-label">Nivel {person.level}</span>
              </td>
              {showLeader && <td>{person.leader || "—"}</td>}
              <td>
                <StepProgress person={person} />
              </td>
              {showTalent && (
                <td>
                  <TalentBadge person={person} />
                </td>
              )}
              <td>
                <Button variant="ghost" size="icon" asChild>
                  <Link
                    to="/personas/$id"
                    params={{ id: person.id }}
                    aria-label={`Ver ficha de ${person.name}`}
                  >
                    <ArrowUpRight />
                  </Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {people.length === 0 && (
        <div className="empty-state">No encontramos personas con estos filtros.</div>
      )}
    </div>
  );
}

export function Restricted(): ReactElement {
  return (
    <div className="restricted">
      <LockKeyhole size={32} />
      <h1>Esta sección no está disponible para tu rol</h1>
      <Button asChild>
        <Link to="/mi-evaluacion">Ir a mi evaluación</Link>
      </Button>
    </div>
  );
}

export function CycleStepper({
  person,
  steps: known,
}: {
  person: Person;
  steps?: ReadonlyArray<boolean>;
}): ReactElement {
  const { skills } = useSkills();
  const steps = known ?? cycleSteps(person, skills);
  return (
    <div className="cycle-stepper">
      {cycleStepNames.map((label, index) => (
        <div className={`cycle-step ${steps[index] === true ? "done" : ""}`} key={label}>
          <span className="step-number">
            {steps[index] === true ? <Check size={16} /> : index + 1}
          </span>
          <div>
            <strong>{label}</strong>
            <span>{steps[index] === true ? "Completado" : "Pendiente"}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
