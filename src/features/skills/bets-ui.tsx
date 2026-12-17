import { useState } from "react";
import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Flag,
  Bell,
  LockKeyhole,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSkills } from "./context";
import { Avatar, PageTitle, Restricted } from "./shared";
import { betPending, canSeeTalent, candidate, formatDate, teamFor } from "./model";
import type { Person, Ratings } from "./model";
import {
  BET_TEST_MODE_ENABLED,
  addDays,
  elapsedDays,
  currentBetRatings,
  downloadBetCalendar,
  isDueDecision,
  isOverdue,
  betStatusNames,
  betTypeNames,
  outcomeNames,
  outcomeOptions,
  outcomeReasonLabel,
  closedOutcomeNames,
  pendingEvents,
  suggestOutcome,
  upcomingChecks,
  eventTitle,
  betSkillLabel,
} from "./bets-model";
import type { Bet, BetAction, BetEvent, BetProgress } from "./bets-model";
import { OpenBetButton, EditBetPlan, ProposalActions, ProposeBetButton } from "./bets-form";
import { BulkBetImport } from "./bet-bulk-panel";

export function BetTestClock(): ReactElement | null {
  const { viewer, actor, today, testToday, setTestToday } = useSkills();
  if (!BET_TEST_MODE_ENABLED || viewer.role !== "superadmin" || actor.role !== "superadmin") {
    return null;
  }
  return (
    <div className="bet-test-clock">
      <label className="flex items-center gap-2">
        <Switch
          checked={testToday !== ""}
          onCheckedChange={(enabled) => {
            setTestToday(enabled ? new Date().toISOString().slice(0, 10) : "");
          }}
        />
        Modo prueba
      </label>
      {testToday !== "" && (
        <>
          <Input
            aria-label="Hoy simulado"
            type="date"
            required
            value={testToday}
            onChange={(event) => {
              setTestToday(event.target.value);
            }}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTestToday(addDays(today, 14));
            }}
          >
            +14 días
          </Button>
          <span>Hoy simulado: {formatDate(today)}</span>
        </>
      )}
    </div>
  );
}

function BetRow({ bet }: { bet: Bet }): ReactElement | null {
  const { people, today } = useSkills();
  const person = people.find((member) => member.id === bet.personId);
  if (person === undefined) {
    return null;
  }
  const next = upcomingChecks(bet, today)[0];
  const late = pendingEvents(bet).some((event) => isOverdue(event, today));
  return (
    <article className="bet-list-row">
      <div className="person-cell">
        <Avatar person={person} />
        <div>
          <strong>{person.name}</strong>
          <span>
            {betTypeNames[bet.type]} · {person.area} · {person.job}
          </span>
        </div>
      </div>
      <div>
        {bet.status === "seguimiento" ? (
          <>
            <strong>
              Día {elapsedDays(bet.start, today)} de {bet.duration}
            </strong>
            <div className="progress-track">
              <progress
                value={Math.min(elapsedDays(bet.start, today), bet.duration)}
                max={bet.duration}
                aria-label={`Seguimiento de ${person.name}`}
              />
            </div>
          </>
        ) : bet.status === "cerrado" ? (
          <>
            <strong>{bet.outcome === null ? "Cerrado" : closedOutcomeNames[bet.outcome]}</strong>
            <small>
              {formatDate(bet.start)} · {formatDate(bet.closed ?? "")}
            </small>
          </>
        ) : (
          <>
            <strong>{betStatusNames[bet.status]}</strong>
            <small>
              {bet.status === "propuesto"
                ? `Inicio propuesto: ${formatDate(bet.start)}`
                : bet.status === "borrador"
                  ? `Inicio previsto: ${formatDate(bet.start)}`
                  : `Descartada el ${formatDate(bet.closed ?? "")}`}
            </small>
          </>
        )}
      </div>
      <div>
        {bet.status === "propuesto" && <small>Propuesto por {bet.contacts.leader.name}</small>}
        {bet.status === "seguimiento" && (
          <>
            <span className={late ? "bet-late" : "status-label"}>
              {late ? "Atrasado" : "Al día"}
            </span>
            <small>
              {next === undefined ? "Sin eventos pendientes" : `Próximo: ${formatDate(next.date)}`}
            </small>
          </>
        )}
      </div>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/bets/$id" params={{ id: bet.id }}>
          Ver Bet
          <ArrowUpRight size={14} />
        </Link>
      </Button>
    </article>
  );
}

export function BetsPage(): ReactElement {
  const { viewer, actor, people, skills, bets, today, talentEnabled } = useSkills();
  if (!canSeeTalent(viewer, talentEnabled)) {
    return <Restricted />;
  }
  const active = bets.filter((bet) => bet.status === "seguimiento");
  const proposed = bets.filter((bet) => bet.status === "propuesto");
  const drafts = bets.filter((bet) => bet.status === "borrador");
  const openIds = [...active, ...proposed, ...drafts].map((bet) => bet.personId);
  const visible = teamFor(viewer, people).filter(
    (person) => person.id !== viewer.id && person.id !== actor.id,
  );
  const pending = visible.filter((person) => betPending(person, openIds));
  const candidates = visible.filter(
    (person) =>
      candidate(person, skills) === "bet" &&
      !openIds.includes(person.id) &&
      !betPending(person, openIds),
  );
  const groups = [
    { title: "Borradores · sin iniciar", items: drafts },
    { title: "Propuestos · esperan a People", items: proposed },
    { title: "En seguimiento", items: active.filter((bet) => !isDueDecision(bet, today)) },
    { title: "Por decidir", items: active.filter((bet) => isDueDecision(bet, today)) },
    {
      title: "Historial",
      items: bets.filter((bet) => bet.status === "cerrado" || bet.status === "descartado"),
    },
  ];
  return (
    <>
      <PageTitle
        eyebrow="TALENTO Y DESARROLLO"
        title="Bets"
        description={
          viewer.role === "lider"
            ? "Proponé un Bet desde «Por abrir», «Candidatos» o la ficha de alguien de tu equipo; People lo confirma."
            : "Planes, evidencia y decisiones de desarrollo."
        }
        action={
          <span className="cycle-pill">
            <LockKeyhole size={14} />
            Confidencial
          </span>
        }
      />
      <BetTestClock />
      <BulkBetImport />
      {pending.length > 0 && (
        <section className="bet-section">
          <div className="section-heading">
            <h2>Por abrir</h2>
            <span className="skill-count">{pending.length}</span>
          </div>
          <div className="talent-list">
            {pending.map((person) => {
              const rated = skills.some((skill) => person.leaderRatings[skill.key] !== undefined);
              return (
                <article className="talent-person" key={person.id}>
                  <div className="person-cell">
                    <Avatar person={person} />
                    <strong>{person.name}</strong>
                  </div>
                  <p>
                    {rated
                      ? "Falta elegir el tipo de Bet y completar fecha de inicio, objetivos y plan."
                      : "Sin skills calificados: el Bet puede ser de crecimiento o de nueva contratación con objetivos del rol, o podés calificar sus skills primero."}
                  </p>
                  <div className="card-bottom">
                    <OpenBetButton person={person} />
                    <ProposeBetButton person={person} />
                    <Button variant="ghost" size="sm" asChild>
                      <Link to="/personas/$id" params={{ id: person.id }}>
                        {rated ? "Ver ficha" : "Calificar skills"}
                        <ArrowUpRight size={14} />
                      </Link>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
      <section className="bet-section">
        <div className="section-heading">
          <h2>Candidatos por underperformance</h2>
          <span className="skill-count">{candidates.length}</span>
        </div>
        <div className="talent-list">
          {candidates.map((person) => (
            <article className="talent-person" key={person.id}>
              <div className="person-cell">
                <Avatar person={person} />
                <strong>{person.name}</strong>
              </div>
              <p>
                Skills en BE:{" "}
                {skills
                  .filter((skill) => person.leaderRatings[skill.key] === "BE")
                  .map((skill) => skill.name)
                  .join(", ")}
              </p>
              <div className="card-bottom">
                <OpenBetButton person={person} />
                <ProposeBetButton person={person} />
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/personas/$id" params={{ id: person.id }}>
                    Ver ficha
                    <ArrowUpRight size={14} />
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
        {candidates.length === 0 && (
          <p className="bet-empty">No hay candidatos con dos o más skills en BE.</p>
        )}
      </section>
      {groups.map((group) => (
        <section className="bet-section" key={group.title}>
          <div className="section-heading">
            <h2>{group.title}</h2>
            <span className="skill-count">{group.items.length}</span>
          </div>
          {group.items.map((bet) => (
            <BetRow key={bet.id} bet={bet} />
          ))}
          {group.items.length === 0 && <p className="bet-empty">Sin registros.</p>}
        </section>
      ))}
    </>
  );
}

function CheckpointForm({
  bet,
  event,
  done,
}: {
  bet: Bet;
  event: BetEvent;
  done: () => void;
}): ReactElement {
  const { today, skills, saveBet, saving } = useSkills();
  const [date, setDate] = useState(event.recorded ?? today);
  const [progress, setProgress] = useState<BetProgress>(event.progress);
  const [ratings, setRatings] = useState<Ratings>(event.ratings);
  const [comments, setComments] = useState(event.comments);
  const [nextSteps, setNextSteps] = useState(event.nextSteps);
  const [error, setError] = useState("");
  async function submit(): Promise<void> {
    if (
      bet.goals.some(
        (goal) =>
          progress[goal.skill] === undefined ||
          progress[goal.skill]?.evidencia.trim() === "" ||
          (event.kind !== "checkin" && ratings[goal.skill] === undefined),
      ) ||
      (bet.goals.length === 0 && comments.trim() === "")
    ) {
      setError(
        bet.goals.length === 0
          ? "Registrá en los comentarios cómo avanzan los objetivos del rol."
          : "Registrá el avance y una evidencia de cada skill; en revisión o decisión también su calificación.",
      );
      return;
    }
    const id = await saveBet({
      kind: "checkpoint",
      betId: bet.id,
      eventId: event.id,
      date,
      progress,
      ratings,
      comments,
      nextSteps,
    });
    if (id === null) {
      setError("No se guardó el seguimiento. Revisá tus permisos y los campos.");
      return;
    }
    done();
  }
  return (
    <form
      className="bet-form"
      onSubmit={(eventSubmit) => {
        eventSubmit.preventDefault();
        void submit();
      }}
    >
      <label className="form-label">
        Fecha del registro
        <Input
          aria-label="Fecha del registro"
          type="date"
          min={bet.start}
          required
          value={date}
          onChange={(change) => {
            setDate(change.target.value);
          }}
        />
      </label>
      {bet.goals.map((goal) => {
        const skill = skills.find((item) => item.key === goal.skill);
        const value = progress[goal.skill];
        return (
          <fieldset key={goal.skill}>
            <legend>{skill?.name ?? goal.skill}</legend>
            <p>{goal.objetivo}</p>
            <Select
              value={value?.avance ?? ""}
              onValueChange={(avance) => {
                if (avance === "Avanza" || avance === "Sin cambios" || avance === "Retrocede") {
                  setProgress({
                    ...progress,
                    [goal.skill]: { avance, evidencia: value?.evidencia ?? "" },
                  });
                }
              }}
            >
              <SelectTrigger aria-label={`Avance de ${skill?.name ?? goal.skill}`}>
                <SelectValue placeholder="Avance" />
              </SelectTrigger>
              <SelectContent>
                {["Avanza", "Sin cambios", "Retrocede"].map((option) => (
                  <SelectItem value={option} key={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              aria-label={`Evidencia de ${skill?.name ?? goal.skill}`}
              required
              maxLength={5000}
              placeholder="Evidencia concreta"
              value={value?.evidencia ?? ""}
              onChange={(change) => {
                setProgress({
                  ...progress,
                  [goal.skill]: {
                    avance: value?.avance ?? "Sin cambios",
                    evidencia: change.target.value,
                  },
                });
              }}
            />
            {event.kind !== "checkin" && (
              <Select
                value={ratings[goal.skill] ?? ""}
                onValueChange={(rating) => {
                  if (rating === "BE" || rating === "ME" || rating === "EE") {
                    setRatings({ ...ratings, [goal.skill]: rating });
                  }
                }}
              >
                <SelectTrigger aria-label={`Calificación de ${skill?.name ?? goal.skill}`}>
                  <SelectValue placeholder="Calificación actual" />
                </SelectTrigger>
                <SelectContent>
                  {["BE", "ME", "EE"].map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </fieldset>
        );
      })}
      <label className="form-label">
        Comentarios
        <Textarea
          aria-label="Comentarios del check-in"
          maxLength={10_000}
          value={comments}
          onChange={(change) => {
            setComments(change.target.value);
          }}
        />
      </label>
      <label className="form-label">
        Próximos pasos
        <Textarea
          aria-label="Próximos pasos"
          maxLength={10_000}
          value={nextSteps}
          onChange={(change) => {
            setNextSteps(change.target.value);
          }}
        />
      </label>
      {error !== "" && (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      )}
      <Button disabled={saving} type="submit">
        <Save size={16} />
        Guardar seguimiento
      </Button>
    </form>
  );
}

function CloseBet({ bet, person }: { bet: Bet; person: Person }): ReactElement {
  const { today, saveBet, saving } = useSkills();
  const suggestion = suggestOutcome(bet, person.leaderRatings, today);
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Extract<BetAction, { kind: "close" }>["outcome"]>(
    suggestion.outcome,
  );
  const [extension, setExtension] = useState<30 | 60 | 90>(30);
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState("");
  async function submit(): Promise<void> {
    const id = await saveBet({ kind: "close", betId: bet.id, date, reason, outcome, extension });
    if (id === null) {
      setError("No se guardó la decisión. Revisá el motivo, la fecha y tus permisos.");
      return;
    }
    setOpen(false);
  }
  return (
    <>
      <Button
        variant="destructive"
        onClick={() => {
          setOutcome(suggestion.outcome);
          setOpen(true);
        }}
      >
        Cerrar Bet
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>Decisión · {person.name}</DialogTitle>
            <DialogDescription>La decisión final es de People.</DialogDescription>
          </DialogHeader>
          <form
            className="bet-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="info-band">
              <strong>Sugerencia: {outcomeNames[suggestion.outcome]}</strong>
              <p>{suggestion.reason}</p>
            </div>
            <Select
              value={outcome}
              onValueChange={(value) => {
                if (
                  value === "superado" ||
                  value === "no_superado" ||
                  value === "extender" ||
                  value === "cancelado"
                ) {
                  setOutcome(value);
                }
              }}
            >
              <SelectTrigger aria-label="Resultado obligatorio">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {outcomeOptions.map((value) => (
                  <SelectItem key={value} value={value}>
                    {outcomeNames[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {outcome === "extender" && (
              <>
                <Select
                  value={String(extension)}
                  onValueChange={(value) => {
                    if (value === "30") {
                      setExtension(30);
                    } else if (value === "60") {
                      setExtension(60);
                    } else if (value === "90") {
                      setExtension(90);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Días de extensión">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[30, 60, 90].map((days) => (
                      <SelectItem value={String(days)} key={days}>
                        {days} días
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p>
                  Nueva decisión: {formatDate(addDays(date, extension))}. Continúa en seguimiento.
                </p>
              </>
            )}
            <label className="form-label">
              {outcome === "extender" ? "Fecha de extensión" : "Fecha de cierre"}
              <Input
                aria-label="Fecha de decisión"
                type="date"
                min={bet.start}
                required
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                }}
              />
            </label>
            <label className="form-label">
              {outcomeReasonLabel[outcome]}
              <Textarea
                aria-label="Motivo de la decisión"
                placeholder="Qué objetivos se cumplieron o no, y con qué evidencia."
                required
                maxLength={10_000}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                }}
              />
            </label>
            {outcome === "cancelado" && (
              <p>No cuenta como resultado en el reporting; se conserva la auditoría.</p>
            )}
            {error !== "" && (
              <p className="text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {outcome === "extender" ? "Confirmar extensión" : "Confirmar cierre"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function BetDetail({ id }: { id: string }): ReactElement {
  const { bets, people, skills, viewer, today, notify } = useSkills();
  const [selected, setSelected] = useState<BetEvent | null>(null);
  const bet = bets.find((item) => item.id === id);
  const person = people.find((member) => member.id === bet?.personId);
  if (bet === undefined || person === undefined) {
    return <Restricted />;
  }
  const current = currentBetRatings(bet);
  const leader = bet.contacts.leader;
  const peopleOwner = bet.contacts.people;
  const next = upcomingChecks(bet, today)[0];
  function calendar(): void {
    if (leader === undefined || peopleOwner === undefined) {
      notify("No se encontraron los responsables de la agenda.");
      return;
    }
    try {
      if (bet !== undefined && person !== undefined) {
        downloadBetCalendar(bet, person, leader, peopleOwner);
      }
    } catch {
      notify("No se pudo generar la agenda: revisá los responsables.");
    }
  }
  return (
    <>
      <Link to="/bets" className="back-link">
        <ArrowLeft size={14} />
        Volver a Bets
      </Link>
      <PageTitle
        eyebrow="DESARROLLO CONFIDENCIAL"
        title={person.name}
        description={
          bet.status === "cerrado"
            ? `${betTypeNames[bet.type]} · Historial · ${bet.outcome === null ? "Cerrado" : closedOutcomeNames[bet.outcome]}`
            : bet.status === "seguimiento"
              ? `${betTypeNames[bet.type]} · Día ${elapsedDays(bet.start, today)} de ${bet.duration} · En seguimiento`
              : `${betTypeNames[bet.type]} · ${betStatusNames[bet.status]}`
        }
        action={
          <span className="cycle-pill">
            <Flag size={14} />
            {betStatusNames[bet.status]}
          </span>
        }
      />
      <BetTestClock />
      <div className="bet-actions">
        {(bet.status === "seguimiento" || bet.status === "cerrado") && (
          <Button variant="outline" onClick={calendar}>
            <CalendarDays size={16} />
            {bet.status === "cerrado" ? "Descargar cancelación" : "Agregar al calendario"}
          </Button>
        )}
        {(bet.status === "propuesto" || bet.status === "borrador") && (
          <ProposalActions bet={bet} person={person} />
        )}
        {viewer.admin && bet.status === "seguimiento" && (
          <>
            <EditBetPlan bet={bet} person={person} />
            <CloseBet key={bet.updated} bet={bet} person={person} />
          </>
        )}
      </div>
      {bet.status === "borrador" && (
        <div className="info-band">
          <strong>Borrador: el seguimiento todavía no empezó</strong>
          <p>
            No hay check-ins agendados ni recordatorios por Slack. People lo revisa con el líder,
            completa lo que falte y lo inicia.
          </p>
        </div>
      )}
      {bet.status === "seguimiento" && (
        <div className="bet-next-check">
          <strong>Próximo check</strong>
          <span>
            {next === undefined
              ? "Sin checks pendientes"
              : `${formatDate(next.date)} · ${next.title}`}
          </span>
          {next !== undefined && next.detail !== "" && <small>{next.detail}</small>}
          <small>
            Los recordatorios van por Slack al líder y a People, nunca a la persona evaluada.
          </small>
        </div>
      )}
      <div className="bet-meta">
        <span>Tipo: {betTypeNames[bet.type]}</span>
        <span>
          {bet.status === "propuesto"
            ? "Inicio propuesto"
            : bet.status === "borrador"
              ? "Inicio previsto"
              : "Inicio"}
          : {formatDate(bet.start)}
        </span>
        <span>Decisión: {formatDate(bet.decision)}</span>
        <span>Líder: {leader?.name ?? bet.leaderId}</span>
        {bet.status !== "propuesto" && <span>People: {peopleOwner?.name ?? bet.peopleId}</span>}
      </div>
      {bet.rationale !== "" && (
        <section className="bet-section">
          <div className="section-heading">
            <h2>Por qué es un Bet</h2>
          </div>
          <div className="bet-plan-text">
            <p>{bet.rationale}</p>
          </div>
        </section>
      )}
      {bet.hardGoals.length > 0 && (
        <section className="bet-section">
          <div className="section-heading">
            <h2>
              {bet.type === "crecimiento"
                ? "Objetivos hard del nuevo rol"
                : "Objetivos hard del rol"}
            </h2>
          </div>
          <ol className="bet-goal-list">
            {bet.hardGoals.map((goal, index) => (
              <li key={index}>{goal.objetivo}</li>
            ))}
          </ol>
        </section>
      )}
      <section className="bet-section">
        <div className="section-heading">
          <h2>
            {bet.goals.length === 0 ? "Plan" : "Skills foco a trabajar y objetivos observables"}
          </h2>
        </div>
        <div className="table-scroll" hidden={bet.goals.length === 0}>
          <table className="comparison">
            <thead>
              <tr>
                <th>Skill y objetivo</th>
                <th>Foco al inicio</th>
                <th>Seguimiento actual</th>
                <th>Objetivo</th>
              </tr>
            </thead>
            <tbody>
              {bet.goals.map((goal) => (
                <tr key={goal.skill}>
                  <td>
                    <strong>
                      {skills.find((skill) => skill.key === goal.skill)?.name ?? goal.skill}
                    </strong>
                    <p>{goal.objetivo}</p>
                  </td>
                  <td>{betSkillLabel(bet.initial[goal.skill])}</td>
                  <td>{betSkillLabel(current[goal.skill])}</td>
                  <td>
                    {current[goal.skill] === "ME" || current[goal.skill] === "EE" ? (
                      <span className="status-label">
                        <Check size={14} />
                        Cumple
                      </span>
                    ) : (
                      "Pendiente"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bet-plan-text">
          <h3>Plan de acción</h3>
          {bet.steps.length === 0 ? (
            <div className="info-band">
              <strong>Este plan todavía no tiene fechas por paso.</strong>
              <p>
                People puede cargar sus checks con «Editar plan y fechas» para programar los avisos.
              </p>
              <p>{bet.plan}</p>
            </div>
          ) : (
            <ol className="bet-event-list">
              {bet.steps
                .toSorted((a, b) => a.fecha.localeCompare(b.fecha))
                .map((step, index) => (
                  <li className="bet-event" key={index}>
                    <div className="bet-event-marker">
                      <CalendarDays size={15} />
                    </div>
                    <div>
                      <h3>{step.fecha === "" ? "Sin fecha" : formatDate(step.fecha)}</h3>
                      <p>{step.accion}</p>
                    </div>
                  </li>
                ))}
            </ol>
          )}
          <h3>Acuerdos</h3>
          <p>{bet.agreements || "Sin acuerdos adicionales."}</p>
        </div>
        {bet.reason !== null && (
          <div className="info-band">
            <strong>
              {bet.status === "cerrado"
                ? `${bet.outcome === null ? "Cierre" : closedOutcomeNames[bet.outcome]} · ${formatDate(bet.closed ?? "")} · Motivo`
                : bet.status === "descartado"
                  ? `Propuesta descartada · ${formatDate(bet.closed ?? "")}`
                  : "Motivo de extensión"}
            </strong>
            <p>{bet.reason}</p>
          </div>
        )}
      </section>
      <section className="bet-section" hidden={bet.events.length === 0}>
        <div className="section-heading">
          <h2>Check-ins y decisión</h2>
        </div>
        <ol className="bet-event-list">
          {bet.events
            .toSorted((a, b) => a.date.localeCompare(b.date))
            .map((event) => (
              <li
                className={`bet-event ${isOverdue(event, today) && bet.status === "seguimiento" ? "bet-event-late" : ""}`}
                key={event.id}
              >
                <div className="bet-event-marker">
                  {event.recorded === null ? <CalendarDays size={15} /> : <Check size={15} />}
                </div>
                <div>
                  <h3>{eventTitle(event)}</h3>
                  <p>
                    {formatDate(event.date)} ·{" "}
                    {event.recorded === null
                      ? event.cancelled
                        ? "Cancelado"
                        : isOverdue(event, today) && bet.status === "seguimiento"
                          ? "Atrasado"
                          : "Pendiente"
                      : `Registrado el ${formatDate(event.recorded)}`}
                  </p>
                  {event.recorded !== null && (
                    <div className="bet-checkpoint-text">
                      {bet.goals.map((goal) => (
                        <p key={goal.skill}>
                          <strong>
                            {skills.find((skill) => skill.key === goal.skill)?.name ?? goal.skill}:{" "}
                            {event.progress[goal.skill]?.avance}
                          </strong>
                          <br />
                          {event.progress[goal.skill]?.evidencia}
                        </p>
                      ))}
                      <p>{event.comments}</p>
                      <p>
                        <strong>Próximos pasos: </strong>
                        {event.nextSteps || "Sin registrar."}
                      </p>
                    </div>
                  )}
                </div>
                {(viewer.admin || viewer.role === "lider") &&
                  bet.status === "seguimiento" &&
                  !event.cancelled && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelected(event);
                      }}
                    >
                      {event.recorded === null ? "Registrar" : "Editar"}
                    </Button>
                  )}
              </li>
            ))}
        </ol>
      </section>
      <section className="bet-section">
        <div className="section-heading">
          <h2>Auditoría</h2>
        </div>
        <div className="bet-audit">
          {bet.audit.map((entry) => (
            <details key={entry.id}>
              <summary>
                {formatDate(entry.date.slice(0, 10))} ·{" "}
                {entry.action === "bets:INSERT"
                  ? "Apertura o propuesta"
                  : entry.action === "bets:UPDATE"
                    ? "Cambio de plan o decisión"
                    : "Agenda o seguimiento"}{" "}
                · {entry.actor === null ? "Datos ficticios" : `Cuenta ${entry.actor}`} ·{" "}
                {entry.effective === null
                  ? ""
                  : `Vista de ${people.find((member) => member.id === entry.effective)?.name ?? entry.effective}`}
              </summary>
              <pre>{entry.details}</pre>
            </details>
          ))}
        </div>
      </section>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
          }
        }}
      >
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>
              {selected?.kind === "revision"
                ? "Revisión formal"
                : selected?.kind === "decision"
                  ? "Registro para la decisión"
                  : "Check-in"}{" "}
              · {person.name}
            </DialogTitle>
            <DialogDescription>Registro confidencial de avances y evidencias.</DialogDescription>
          </DialogHeader>
          {selected !== null && (
            <CheckpointForm
              key={selected.id}
              bet={bet}
              event={selected}
              done={() => {
                setSelected(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProposalNotice(): ReactElement | null {
  const { bets, people, viewer } = useSkills();
  const proposed = bets.filter((bet) => bet.status === "propuesto");
  if (!viewer.admin || proposed.length === 0) {
    return null;
  }
  return (
    <section className="bet-section">
      <div className="section-heading">
        <h2>
          <Bell size={16} className="inline mr-2" />
          Propuestas de Bet para revisar
        </h2>
      </div>
      {proposed.map((bet) => (
        <div className="bet-reminder" key={bet.id}>
          <span>
            {bet.contacts.leader.name} propuso un Bet de {betTypeNames[bet.type].toLowerCase()} para{" "}
            {people.find((person) => person.id === bet.personId)?.name ?? "una persona"}
          </span>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/bets/$id" params={{ id: bet.id }}>
              Revisar propuesta
              <ArrowUpRight size={14} />
            </Link>
          </Button>
        </div>
      ))}
    </section>
  );
}

export function BetReminders(): ReactElement | null {
  const { bets, people, viewer, today, talentEnabled } = useSkills();
  if (!canSeeTalent(viewer, talentEnabled)) {
    return null;
  }
  const reminders = bets.flatMap((bet) =>
    upcomingChecks(bet, today)
      .filter((check) => check.date <= addDays(today, 2))
      .map((check) => ({
        bet,
        check,
        person: people.find((person) => person.id === bet.personId),
      })),
  );
  if (reminders.length === 0) {
    return null;
  }
  return (
    <section className="bet-section">
      <div className="section-heading">
        <h2>
          <Bell size={16} className="inline mr-2" />
          Avisos de desarrollo
        </h2>
      </div>
      {reminders.map(({ bet, check, person }) => {
        const late = check.date < today;
        const message = `${check.title} · ${person?.name ?? "Persona"}${late ? " · Atrasado" : check.date === today ? " · Hoy" : ""}`;
        return (
          <div className="bet-reminder" key={`${bet.id}-${check.key}`}>
            <span className={late ? "bet-late" : ""}>
              {message} · {formatDate(check.date)}
            </span>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/bets/$id" params={{ id: bet.id }}>
                Ver seguimiento
                <ArrowUpRight size={14} />
              </Link>
            </Button>
          </div>
        );
      })}
    </section>
  );
}
