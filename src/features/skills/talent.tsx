import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { Star, Flag, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSkills } from "./context";
import {
  betDays,
  betDecision,
  canSeeTalent,
  candidate,
  formatDate,
  skillsFor,
  teamFor,
  visibleTalent,
} from "./model";
import type { Person } from "./model";
import { Avatar, PageTitle, RatingBadge, Restricted, TalentBadge } from "./shared";

export function TalentPage({ kind }: { kind: "top" | "bet" }): ReactElement {
  const { viewer, people, skills, talentEnabled, cycle } = useSkills();
  if (!canSeeTalent(viewer, talentEnabled)) {
    return <Restricted />;
  }
  const scope = teamFor(viewer, people).filter((person) =>
    visibleTalent(viewer, person, talentEnabled),
  );
  const confirmed = scope.filter((person) => person.talent === kind);
  const candidates = scope.filter(
    (person) => person.talent === "" && candidate(person, skills) === kind,
  );
  const title = kind === "top" ? "Top Talent" : "Bets";
  return (
    <>
      <PageTitle
        eyebrow="TALENTO Y DESARROLLO"
        title={title}
        description={
          kind === "top"
            ? "Personas que elevan la vara y multiplican su impacto."
            : "Un acompañamiento concreto para volver a alcanzar la vara."
        }
        action={
          <span className="cycle-pill">
            {kind === "top" ? <Star size={15} /> : <Flag size={15} />}
            {confirmed.length} {kind === "top" ? "confirmados" : "en seguimiento"}
          </span>
        }
      />
      <section>
        <div className="section-heading">
          <div>
            <h2>{kind === "top" ? "Top Talent confirmados" : "En seguimiento"}</h2>
            <p>Ciclo {cycle.name}</p>
          </div>
        </div>
        <div className="talent-list">
          {confirmed.map((person) => (
            <TalentPerson key={person.id} person={person} kind={kind} confirmed />
          ))}
        </div>
        {confirmed.length === 0 && (
          <div className="empty-state">
            Todavía no hay personas {kind === "top" ? "confirmadas" : "en seguimiento"} en tu
            alcance.
          </div>
        )}
      </section>
      <section className="talent-section">
        <div className="section-heading">
          <div>
            <h2>Candidatos a {title}</h2>
            <p>
              {kind === "top"
                ? "Ningún BE y EE en más de la mitad de sus skills."
                : "Dos o más BE en la evaluación del líder."}
            </p>
          </div>
          <span className="skill-count">{candidates.length} candidatos</span>
        </div>
        <div className="talent-list">
          {candidates.map((person) => (
            <TalentPerson key={person.id} person={person} kind={kind} confirmed={false} />
          ))}
        </div>
        {candidates.length === 0 && (
          <div className="empty-state">No hay candidatos con estas condiciones.</div>
        )}
      </section>
    </>
  );
}

function TalentPerson({
  person,
  kind,
  confirmed,
}: {
  person: Person;
  kind: "top" | "bet";
  confirmed: boolean;
}): ReactElement {
  const { skills } = useSkills();
  const days =
    person.betStart === "" ? 0 : betDays(person.betStart, new Date().toISOString().slice(0, 10));
  return (
    <article className="talent-person">
      <div className="talent-person-top">
        <Avatar person={person} />
        <div>
          <h3>{person.name}</h3>
          <p>{person.job}</p>
        </div>
      </div>
      <p>
        {person.area} · Nivel {person.level}
      </p>
      <div className="ratings">
        {skillsFor(person, skills).map((skill) => (
          <span title={skill.name} key={skill.key}>
            <RatingBadge rating={person.leaderRatings[skill.key]} />
          </span>
        ))}
      </div>
      {kind === "bet" && confirmed && person.betStart !== "" && (
        <div className="bet-timeline">
          <div>
            <strong>Día {days} de 90</strong>
            <span>{Math.round((days / 90) * 100)}%</span>
          </div>
          <div className="progress-track">
            <progress value={days} max={90} aria-label={`Seguimiento de ${person.name}`} />
          </div>
          <div className="bet-dates">
            <span>
              Inicio
              <br />
              {formatDate(person.betStart)}
            </span>
            <span>
              Decisión
              <br />
              {formatDate(betDecision(person.betStart))}
            </span>
          </div>
        </div>
      )}
      <div className="card-bottom">
        {confirmed ? (
          <TalentBadge person={person} />
        ) : (
          <span className={`talent-badge talent-${kind}`}>Candidato</span>
        )}
        <Button variant="ghost" size="sm" asChild>
          <Link to="/personas/$id" params={{ id: person.id }}>
            Ver ficha
            <ArrowUpRight size={13} />
          </Link>
        </Button>
      </div>
    </article>
  );
}
