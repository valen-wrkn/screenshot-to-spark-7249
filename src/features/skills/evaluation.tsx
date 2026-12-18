import { useState } from "react";
import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Check,
  Send,
  Save,
  Archive,
  RotateCcw,
  LockKeyhole,
  BadgeCheck,
  Scale,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSkills } from "./context";
import {
  canConverse,
  canEditPerson,
  canReadLeader,
  canReadSelf,
  canSeePerson,
  canShareFeedback,
  candidate,
  cycleStepNames,
  focusTitle,
  ownCycleSteps,
  formatDate,
  levelNames,
  ratingsComplete,
  ratingNames,
  ratingOptions,
  missingLeaderEvidence,
  evaluationComplete,
  stageHelp,
  stageNames,
  selfEvaluationEnabled,
  skillsFor,
  visibleTalent,
} from "./model";
import type { Person, Skill, Rating } from "./model";
import { Avatar, CycleStepper, PageTitle, RatingBadge, Restricted, TalentBadge } from "./shared";
import { FeedbackAssistant } from "./feedback-assistant";
import { analyzeFeedback } from "./feedback-ai.functions";
import { appendFeedbackSummary, conversationSections } from "./feedback-ai";
import { OpenBetButton, ProposeBetButton } from "./bets-form";
import { ReopenEvaluationButton } from "./reopen-evaluation";

export function RatingChooser({
  skill,
  rating,
  onChange,
  disabled = false,
}: {
  skill: Skill;
  rating: Rating | undefined;
  onChange: (value: Rating) => void;
  disabled?: boolean;
}): ReactElement {
  return (
    <div className="rating-grid">
      {ratingOptions.map((option) => (
        <Button
          variant="rating"
          className={`choice-${option}`}
          key={option}
          aria-label={`${skill.name}: ${option}`}
          aria-pressed={rating === option}
          disabled={disabled}
          onClick={() => {
            onChange(option);
          }}
        >
          <div className="rating-option-head">
            <RatingBadge rating={option} />
            <span>{ratingNames[option]}</span>
            {rating === option && <Check size={14} />}
          </div>
          <p>{skill[option]}</p>
        </Button>
      ))}
    </div>
  );
}

function LeaderEvaluation({ person }: { person: Person }): ReactElement {
  const { skills, updatePerson, savePerson, saving, cycle, viewer } = useSkills();
  const applicable = skillsFor(person, skills);
  const [checked, setChecked] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const missing = missingLeaderEvidence(person.leaderRatings, person.leaderEvidence);
  const locked = person.stage === "final";
  const admin = viewer.admin;
  function save(next: "none" | "ready" | "final", message: string): void {
    setChecked(true);
    setIncomplete(false);
    if (missing.length > 0) {
      return;
    }
    if (next !== "none" && !evaluationComplete(person, skills)) {
      setIncomplete(true);
      return;
    }
    void savePerson(
      person.id,
      { kind: "leader", ratings: person.leaderRatings, evidence: person.leaderEvidence, next },
      message,
    );
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Evaluación del líder</h2>
          <p>
            {applicable.filter((skill) => person.leaderRatings[skill.key] !== undefined).length} de{" "}
            {applicable.length} skills calificados
          </p>
        </div>
        <span className={`status-label stage-${person.stage}`}>
          {person.stage === "borrador" ? <Scale size={14} /> : <Check size={14} />}
          {stageNames[person.stage]}
        </span>
      </div>
      <div className={`info-band stage-band stage-band-${person.stage}`}>
        <strong>{stageNames[person.stage]}</strong>
        <p>{stageHelp[person.stage]}</p>
      </div>
      {applicable.map((skill) => (
        <section className="skill-evaluation" key={skill.key}>
          <div className="skill-evaluation-head">
            <h3>{skill.name}</h3>
            <RatingBadge rating={person.leaderRatings[skill.key]} />
          </div>
          <p className="skill-signal">{skill.signal}</p>
          <RatingChooser
            skill={skill}
            rating={person.leaderRatings[skill.key]}
            disabled={locked}
            onChange={(rating) => {
              updatePerson(person.id, {
                leaderRatings: { ...person.leaderRatings, [skill.key]: rating },
              });
            }}
          />
          <div className="evidence-field">
            <label className="form-label" htmlFor={`leader-evidence-${skill.key}`}>
              Evidencia y ejemplos de esta calificación · Obligatorio
            </label>
            <Textarea
              id={`leader-evidence-${skill.key}`}
              placeholder="Contá situaciones concretas por las que este skill está en ese nivel."
              value={person.leaderEvidence[skill.key] ?? ""}
              maxLength={10_000}
              disabled={locked}
              aria-invalid={checked && missing.includes(skill.key)}
              onChange={(event) => {
                updatePerson(person.id, {
                  leaderEvidence: { ...person.leaderEvidence, [skill.key]: event.target.value },
                });
              }}
            />
            {checked && missing.includes(skill.key) && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                Contá la evidencia o los ejemplos antes de guardar.
              </p>
            )}
          </div>
        </section>
      ))}
      {incomplete && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Calificá todos los skills con su evidencia antes de continuar.
        </p>
      )}
      <div className="form-actions">
        <span>
          {locked
            ? "Versión final guardada: la persona no ve calificaciones ni evidencias."
            : "La persona no ve este borrador ni las calificaciones."}
        </span>
        {!locked && (
          <Button
            variant="outline"
            disabled={saving || !cycle.open}
            onClick={() => {
              save(
                "none",
                person.stage === "calibrado"
                  ? `Ajustes de ${person.name} guardados.`
                  : `Borrador de ${person.name} guardado.`,
              );
            }}
          >
            <Save />
            {person.stage === "calibrado" ? "Guardar ajustes" : "Guardar borrador"}
          </Button>
        )}
        {person.stage === "borrador" && (
          <Button
            disabled={saving || !cycle.open}
            onClick={() => {
              save("ready", `Borrador de ${person.name} listo para calibrar.`);
            }}
          >
            <Send />
            Listo para calibrar
          </Button>
        )}
        {person.stage === "listo" && admin && (
          <Button
            disabled={saving || !cycle.open}
            onClick={() => {
              void savePerson(
                person.id,
                { kind: "stage", step: "calibrate" },
                `Evaluación de ${person.name} calibrada.`,
              );
            }}
          >
            <BadgeCheck />
            Marcar calibrada
          </Button>
        )}
        {person.stage === "calibrado" && (
          <Button
            disabled={saving || !cycle.open}
            onClick={() => {
              save("final", `Versión final de ${person.name} guardada. Ya podés tener la 1:1.`);
            }}
          >
            <BadgeCheck />
            Guardar versión final
          </Button>
        )}
        {locked && admin && (
          <ReopenEvaluationButton
            personName={person.name}
            disabled={saving || !cycle.open}
            onReopen={() =>
              savePerson(
                person.id,
                { kind: "stage", step: "reopen" },
                `Evaluación de ${person.name} reabierta. Se conservó lo cargado; el líder ya puede corregirla y guardar la versión final.`,
              )
            }
          />
        )}
      </div>
    </>
  );
}

export function Comparison({ person }: { person: Person }): ReactElement {
  const { viewer, people, skills } = useSkills();
  if (!canReadSelf(viewer, person, people)) {
    return (
      <div className="empty-state">
        <LockKeyhole className="mx-auto mb-4" size={25} />
        <h3>Autoevaluación pendiente de envío</h3>
        <p className="mt-3">La vas a ver cuando {person.name.split(" ")[0]} la envíe.</p>
      </div>
    );
  }
  const leaderVisible = canReadLeader(viewer, person, people);
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>{leaderVisible ? "Dos miradas, una conversación" : "Tu autoevaluación"}</h2>
          <p>
            {person.submitted === ""
              ? "Borrador sin enviar"
              : `Enviada el ${formatDate(person.submitted)}`}
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="comparison">
          <thead>
            <tr>
              <th>Skill y evidencia</th>
              <th>Autoevaluación</th>
              {leaderVisible && (
                <>
                  <th>Líder</th>
                  <th>Comparación</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {skillsFor(person, skills).map((skill) => {
              const selfRating = person.selfRatings[skill.key];
              const leaderRating = person.leaderRatings[skill.key];
              return (
                <tr key={skill.key}>
                  <td>
                    <strong>{skill.name}</strong>
                    <p>{person.evidence[skill.key] ?? "Sin evidencia registrada."}</p>
                  </td>
                  <td>
                    <RatingBadge rating={selfRating} />
                  </td>
                  {leaderVisible && (
                    <>
                      <td>
                        <RatingBadge rating={leaderRating} />
                        {(person.leaderEvidence[skill.key] ?? "") !== "" && (
                          <p className="mt-2">{person.leaderEvidence[skill.key]}</p>
                        )}
                      </td>
                      <td>
                        {selfRating === undefined || leaderRating === undefined ? (
                          <span className="text-muted-foreground">Pendiente</span>
                        ) : (
                          <span className={selfRating === leaderRating ? "match" : "disagree"}>
                            {selfRating === leaderRating ? "Coinciden" : "Para conversar"}
                          </span>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ConversationForm({ person }: { person: Person }): ReactElement {
  const { savePerson, saving, actor, viewerId, cycle } = useSkills();
  const analyze = useServerFn(analyzeFeedback);
  const [draft, setDraft] = useState(person.conversation);
  const [dirty, setDirty] = useState(false);
  const [confirmShare, setConfirmShare] = useState(false);
  const canShare = canShareFeedback(draft, dirty);
  if (!canConverse(person)) {
    return (
      <div className="empty-state">
        <LockKeyhole className="mx-auto mb-4" size={25} />
        <h3>La conversación 1:1 se habilita con la versión final</h3>
        <p className="mt-3">
          Primero People calibra la evaluación en el people review; después hacés los ajustes y
          guardás la versión final.
        </p>
      </div>
    );
  }
  async function save(): Promise<void> {
    const saved = { ...draft, saved: true };
    const success = await savePerson(
      person.id,
      { kind: "conversation", date: draft.date, notes: draft.notes, agreements: draft.agreements },
      `Conversación 1:1 de ${person.name} guardada.`,
    );
    if (!success) {
      return;
    }
    setDraft(saved);
    setDirty(false);
  }
  async function share(): Promise<void> {
    if (!canShare) {
      return;
    }
    const success = await savePerson(
      person.id,
      { kind: "share" },
      `Devolución compartida con ${person.name}.`,
    );
    if (!success) {
      return;
    }
    const shared = { ...draft, shared: true };
    setDraft(shared);
    setConfirmShare(false);
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Conversación 1:1</h2>
          <p>Un espacio para alinear expectativas y acordar lo que sigue.</p>
        </div>
        {draft.shared && (
          <span className="status-label">
            <Check size={14} />
            Devolución compartida
          </span>
        )}
      </div>
      <form
        className="conversation-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FeedbackAssistant
          disabled={saving || !person.active || !cycle.open}
          personName={person.name}
          analyze={(transcript) =>
            analyze({
              data: {
                personId: person.id,
                viewerId: viewerId === actor.id ? null : viewerId,
                transcript,
                consent: true,
              },
            })
          }
          apply={(summary) => {
            const combined = appendFeedbackSummary(draft.notes, draft.agreements, summary);
            if (combined.notes.length > 10_000 || combined.agreements.length > 10_000) {
              return false;
            }
            setDraft({ ...draft, ...combined });
            setDirty(true);
            return true;
          }}
        />
        <div>
          <label className="form-label" htmlFor="conversation-date">
            Fecha de la conversación
          </label>
          <Input
            type="date"
            id="conversation-date"
            required
            value={draft.date}
            onChange={(event) => {
              setDraft({ ...draft, date: event.target.value });
              setDirty(true);
            }}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="conversation-notes">
            Notas de la conversación
          </label>
          <Textarea
            id="conversation-notes"
            required
            maxLength={10_000}
            placeholder="¿Qué conversaron? Registrá los puntos principales."
            value={draft.notes}
            onChange={(event) => {
              setDraft({ ...draft, notes: event.target.value });
              setDirty(true);
            }}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="conversation-agreements">
            Acuerdos y próximos pasos
          </label>
          <Textarea
            id="conversation-agreements"
            maxLength={10_000}
            placeholder="Objetivos, responsables y fechas de seguimiento."
            value={draft.agreements}
            onChange={(event) => {
              setDraft({ ...draft, agreements: event.target.value });
              setDirty(true);
            }}
          />
        </div>
        <div className="form-actions">
          <span>
            {dirty
              ? "Cambios sin guardar"
              : draft.saved
                ? "Registro guardado"
                : "Todavía no hay un registro guardado"}
          </span>
          <Button variant="outline" type="submit" disabled={saving || !cycle.open}>
            <Save />
            Guardar registro
          </Button>
          <Button
            type="button"
            disabled={!canShare || saving || !cycle.open}
            onClick={() => {
              setConfirmShare(true);
            }}
          >
            <Send />
            Compartir devolución
          </Button>
        </div>
      </form>
      <Dialog open={confirmShare} onOpenChange={setConfirmShare}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Compartir la devolución?</DialogTitle>
            <DialogDescription>
              {person.name} va a recibir por Slack y ver en «Mi conversación» los skills foco, el
              resumen de la conversación y los acuerdos. No ve calificaciones ni evidencias.
            </DialogDescription>
          </DialogHeader>
          <div className="confirmation-actions">
            <Button
              variant="outline"
              onClick={() => {
                setConfirmShare(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                void share();
              }}
            >
              Compartir devolución
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PersonPage({ id }: { id: string }): ReactElement {
  const { people, viewer } = useSkills();
  const person = people.find((member) => member.id === id);
  if (person === undefined || !canSeePerson(viewer, person, people)) {
    return <Restricted />;
  }
  if (person.id === viewer.id) {
    return <MyEvaluation />;
  }
  return <PersonDetail key={`${viewer.id}-${id}`} person={person} />;
}

function ReadOnlyPerson({
  person,
  conversation,
}: {
  person: Person;
  conversation: boolean;
}): ReactElement {
  const { skills } = useSkills();
  return (
    <>
      <div className="info-band">Tu acceso es de solo lectura. People gestiona los cambios.</div>
      {conversation ? (
        <section className="skill-evaluation">
          <h2>Conversación 1:1</h2>
          {person.conversation.saved ? (
            <>
              <p>{formatDate(person.conversation.date)}</p>
              <p className="whitespace-pre-wrap">{person.conversation.notes}</p>
              <h3>Acuerdos</h3>
              <p className="whitespace-pre-wrap">
                {person.conversation.agreements || "Sin acuerdos."}
              </p>
            </>
          ) : (
            <p>Todavía no se guardó la conversación.</p>
          )}
        </section>
      ) : (
        skillsFor(person, skills).map((skill) => {
          const rating = person.leaderRatings[skill.key];
          return (
            <section className="skill-evaluation" key={skill.key}>
              <h3>{skill.name}</h3>
              <p>{rating === undefined ? "Sin calificar" : ratingNames[rating]}</p>
              <p className="whitespace-pre-wrap">
                {person.leaderEvidence[skill.key] ?? "Sin evidencia."}
              </p>
            </section>
          );
        })
      )}
    </>
  );
}

function PersonDetail({ person }: { person: Person }): ReactElement {
  const { viewer, skills, savePerson, saving, talentEnabled } = useSkills();
  const [tab, setTab] = useState("leader");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const reading = candidate(person, skills);
  return (
    <>
      <Link to="/personas" className="back-link">
        <ArrowLeft size={13} />
        {viewer.role === "lider" ? "Volver a mi equipo" : "Volver a personas"}
      </Link>
      <div className="person-header">
        <Avatar person={person} large />
        <div>
          <h1>{person.name}</h1>
          <p>
            {person.job} · {person.area}
          </p>
          <div className="person-meta">
            <span className="level-label">
              Nivel {person.level} · {levelNames[person.level]}
            </span>
            <span>Líder: {person.leader || "—"}</span>
            <TalentBadge person={person} />
          </div>
        </div>
        {viewer.role === "lider" && (
          <div className="header-actions">
            <ProposeBetButton person={person} />
          </div>
        )}
        {viewer.admin && (
          <div className="header-actions">
            <OpenBetButton person={person} />
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => {
                if (person.active) {
                  setConfirmDeactivate(true);
                } else {
                  void savePerson(
                    person.id,
                    { kind: "active", active: true },
                    `${person.name} restaurada.`,
                  );
                }
              }}
            >
              {person.active ? <Archive /> : <RotateCcw />}
              {person.active ? "Dar de baja" : "Restaurar persona"}
            </Button>
          </div>
        )}
      </div>
      {!person.active && (
        <div className="info-band">Esta persona está de baja. Su historial se conserva.</div>
      )}
      <CycleStepper person={person} />
      <div className="evaluation-tabs" role="tablist" aria-label="Ficha de persona">
        {[
          { id: "leader", label: "Evaluación del líder" },
          ...(selfEvaluationEnabled ? [{ id: "self", label: "Autoevaluación" }] : []),
          { id: "conversation", label: "Conversación 1:1" },
        ].map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "tab-active" : ""}
            onClick={() => {
              setTab(item.id);
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div role="tabpanel">
        {canEditPerson(viewer) ? (
          tab === "leader" ? (
            <LeaderEvaluation person={person} />
          ) : tab === "self" ? (
            <Comparison person={person} />
          ) : (
            <ConversationForm person={person} />
          )
        ) : (
          <ReadOnlyPerson person={person} conversation={tab === "conversation"} />
        )}
      </div>
      {visibleTalent(viewer, person, talentEnabled) && reading !== "" && (
        <div className="info-band">
          <strong>
            Lectura del ciclo · {reading === "top" ? "Supera la vara" : "Candidato a Bet"}
          </strong>
          <p>
            {reading === "top"
              ? "Ningún BE y EE en más de la mitad de sus skills."
              : "Dos o más skills por debajo de las expectativas. Acordá un plan de acompañamiento."}
          </p>
        </div>
      )}
      <Dialog open={confirmDeactivate} onOpenChange={setConfirmDeactivate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Dar de baja a {person.name}?</DialogTitle>
            <DialogDescription>
              Se va a excluir del ciclo activo. Su historial se conserva y podés restaurarla cuando
              lo necesites.
            </DialogDescription>
          </DialogHeader>
          <div className="confirmation-actions">
            <Button
              variant="outline"
              onClick={() => {
                setConfirmDeactivate(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => {
                void savePerson(
                  person.id,
                  { kind: "active", active: false },
                  `${person.name} dada de baja.`,
                ).then((success) => {
                  if (success) {
                    setConfirmDeactivate(false);
                  }
                  return success;
                });
              }}
            >
              Confirmar baja
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function MyEvaluation(): ReactElement {
  const { viewer } = useSkills();
  return (
    <>
      <PageTitle
        eyebrow="MI CRECIMIENTO"
        title="Mi conversación"
        description={`${viewer.job} · Nivel ${viewer.level} · ${levelNames[viewer.level]}`}
        action={
          <span className="cycle-pill">
            {ownCycleSteps(viewer).filter(Boolean).length} de {cycleStepNames.length} pasos
          </span>
        }
      />
      <CycleStepper person={viewer} steps={ownCycleSteps(viewer)} />
      {selfEvaluationEnabled && <SelfEvaluation key={viewer.id} person={viewer} />}
      {selfEvaluationEnabled && viewer.submitted !== "" && !viewer.conversation.shared && (
        <Comparison person={viewer} />
      )}
      {viewer.conversation.shared ? (
        <>
          <div className="info-band">
            <strong>Tu devolución ya está compartida</strong>
            <p>Conversación del {formatDate(viewer.conversation.date)}</p>
          </div>
          {selfEvaluationEnabled && <Comparison person={viewer} />}
          <FeedbackHighlights person={viewer} />
        </>
      ) : (
        <div className="info-band">
          <strong>Tu devolución está pendiente</strong>
          <p>
            El resumen de la conversación y los acuerdos van a estar disponibles cuando tu líder
            comparta la devolución.
          </p>
        </div>
      )}
    </>
  );
}

// What the evaluated person gets: focus skills, summary and agreements; never ratings or evidence.
function FeedbackHighlights({ person }: { person: Person }): ReactElement {
  const { skills, focusSkills } = useSkills();
  const focus = skills.filter((skill) => focusSkills.includes(skill.key));
  const sections = conversationSections(person.conversation.notes, person.conversation.agreements);
  return (
    <div className="feedback-highlights">
      {focus.length > 0 && (
        <section className="feedback-focus">
          <h2>{focusTitle(focus.length)}</h2>
          <p>Donde conviene poner tu energía en este ciclo.</p>
          <ul>
            {focus.map((skill) => (
              <li key={skill.key}>
                <strong>{skill.name}</strong>
                <span>{skill.signal}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sections.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.lines.length === 1 ? (
            <p>{section.lines[0]}</p>
          ) : (
            <ul>
              {section.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function SelfEvaluation({ person }: { person: Person }): ReactElement {
  const { skills, updatePerson, savePerson, saving } = useSkills();
  const submitted = person.submitted !== "";
  const applicable = skillsFor(person, skills);
  const ready = ratingsComplete(person, skills, person.selfRatings);
  if (submitted) {
    return (
      <div className="section-heading">
        <div>
          <h2>Autoevaluación enviada</h2>
          <p>
            {formatDate(person.submitted)} · {applicable.length} skills calificados
          </p>
        </div>
        <span className="status-label">
          <Check size={15} />
          Enviada
        </span>
      </div>
    );
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Tu mirada sobre este ciclo</h2>
          <p>
            {applicable.filter((skill) => person.selfRatings[skill.key] !== undefined).length} de{" "}
            {applicable.length} skills calificados
          </p>
        </div>
      </div>
      {applicable.map((skill) => (
        <section className="skill-evaluation" key={skill.key}>
          <h3>{skill.name}</h3>
          <p className="skill-signal mt-2">{skill.signal}</p>
          <RatingChooser
            skill={skill}
            rating={person.selfRatings[skill.key]}
            onChange={(rating) => {
              updatePerson(person.id, {
                selfRatings: { ...person.selfRatings, [skill.key]: rating },
              });
            }}
          />
          <div className="evidence-field">
            <label className="form-label" htmlFor={`evidence-${skill.key}`}>
              Evidencia y ejemplos concretos
            </label>
            <Textarea
              id={`evidence-${skill.key}`}
              placeholder="Contá una situación, lo que hiciste y el resultado."
              value={person.evidence[skill.key] ?? ""}
              onChange={(event) => {
                updatePerson(person.id, {
                  evidence: { ...person.evidence, [skill.key]: event.target.value },
                });
              }}
            />
          </div>
        </section>
      ))}
      <div className="form-actions">
        <span>
          {ready ? "Todos los skills están calificados." : "Te quedan skills por calificar."}
        </span>
        <Button
          variant="outline"
          disabled={saving}
          onClick={() => {
            void savePerson(
              person.id,
              {
                kind: "self",
                ratings: person.selfRatings,
                evidence: person.evidence,
                submit: false,
              },
              "Borrador guardado.",
            );
          }}
        >
          <Save />
          Guardar borrador
        </Button>
        <Button
          disabled={!ready || saving}
          onClick={() => {
            if (ready) {
              void savePerson(
                person.id,
                {
                  kind: "self",
                  ratings: person.selfRatings,
                  evidence: person.evidence,
                  submit: true,
                },
                "Autoevaluación enviada. Tu líder ya puede verla.",
              );
            }
          }}
        >
          <Send />
          Enviar autoevaluación
        </Button>
      </div>
    </>
  );
}
