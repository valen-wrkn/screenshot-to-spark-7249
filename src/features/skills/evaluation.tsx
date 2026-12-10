import { useState } from "react";
import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Check,
  Send,
  Save,
  MessageSquare,
  Archive,
  RotateCcw,
  LockKeyhole,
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
  canReadLeader,
  canReadSelf,
  canSeePerson,
  canShareFeedback,
  candidate,
  cycleProgress,
  cycleStepNames,
  formatDate,
  levelNames,
  ratingsComplete,
  ratingNames,
  ratingOptions,
  missingLeaderEvidence,
  selfEvaluationEnabled,
  skillsFor,
  visibleTalent,
} from "./model";
import type { Person, Skill, Rating } from "./model";
import { Avatar, CycleStepper, PageTitle, RatingBadge, Restricted, TalentBadge } from "./shared";
import { FeedbackAssistant } from "./feedback-assistant";
import { analyzeFeedback } from "./feedback-ai.functions";
import { appendFeedbackSummary } from "./feedback-ai";
import { OpenBetButton, ProposeBetButton } from "./bets-form";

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
  const { skills, updatePerson, savePerson, saving, cycle } = useSkills();
  const applicable = skillsFor(person, skills);
  const [checked, setChecked] = useState(false);
  const missing = missingLeaderEvidence(person.leaderRatings, person.leaderEvidence);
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
      <div className="form-actions">
        <span>La devolución todavía no es visible para la persona hasta que la compartas.</span>
        <Button
          disabled={saving || !cycle.open}
          onClick={() => {
            setChecked(true);
            if (missing.length > 0) {
              return;
            }
            void savePerson(
              person.id,
              { kind: "leader", ratings: person.leaderRatings, evidence: person.leaderEvidence },
              `Evaluación de ${person.name} guardada.`,
            );
          }}
        >
          <Save />
          Guardar evaluación
        </Button>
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
              {person.name} va a poder ver las calificaciones de su líder, la comparación y los
              acuerdos.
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
        {viewer.role === "superadmin" && (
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
        {tab === "leader" ? (
          <LeaderEvaluation person={person} />
        ) : tab === "self" ? (
          <Comparison person={person} />
        ) : (
          <ConversationForm person={person} />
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
  const { viewer, skills } = useSkills();
  return (
    <>
      <PageTitle
        eyebrow="MI CRECIMIENTO"
        title="Mi evaluación"
        description={`${viewer.job} · Nivel ${viewer.level} · ${levelNames[viewer.level]}`}
        action={
          <span className="cycle-pill">
            {cycleProgress(viewer, skills)} de {cycleStepNames.length} pasos
          </span>
        }
      />
      <CycleStepper person={viewer} />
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
          {selfEvaluationEnabled ? (
            <Comparison person={viewer} />
          ) : (
            <LeaderFeedback person={viewer} />
          )}
          <div className="info-band">
            <strong>
              <MessageSquare size={15} className="inline mr-2" />
              Acuerdos y próximos pasos
            </strong>
            <p>{viewer.conversation.agreements || "Sin acuerdos registrados."}</p>
            <strong className="mt-4">Notas de la conversación</strong>
            <p>{viewer.conversation.notes}</p>
          </div>
        </>
      ) : (
        <div className="info-band">
          <strong>Tu devolución está pendiente</strong>
          <p>
            Las calificaciones de tu líder y los acuerdos van a estar disponibles cuando comparta la
            devolución.
          </p>
        </div>
      )}
    </>
  );
}

function LeaderFeedback({ person }: { person: Person }): ReactElement {
  const { skills } = useSkills();
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>La evaluación de tu líder</h2>
          <p>Cómo te ve en cada skill, con sus ejemplos.</p>
        </div>
      </div>
      <div className="table-scroll">
        <table className="comparison">
          <thead>
            <tr>
              <th>Skill</th>
              <th>Calificación</th>
              <th>Evidencia y ejemplos</th>
            </tr>
          </thead>
          <tbody>
            {skillsFor(person, skills).map((skill) => (
              <tr key={skill.key}>
                <td>
                  <strong>{skill.name}</strong>
                </td>
                <td>
                  <RatingBadge rating={person.leaderRatings[skill.key]} />
                </td>
                <td>
                  <p>{person.leaderEvidence[skill.key] ?? "Sin evidencia registrada."}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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
