import { useState } from "react";
import type { ReactElement } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Flag, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import { skillsFor, teamFor } from "./model";
import type { Person } from "./model";
import {
  betDurationProblem,
  betTypeDuration,
  betTypeHelp,
  betTypeNames,
  betTypeOptions,
  canDecideProposal,
  canProposeBet,
  canWithdrawProposal,
  checkinsProblem,
  hasOpenBet,
  planProblem,
  planText,
} from "./bets-model";
import type { Bet, BetGoal, BetHardGoal, BetStep, BetType } from "./bets-model";
import { BetDocumentImport } from "./bet-import-panel";

export function PersonSelector({
  label,
  value,
  people,
  onChange,
}: {
  label: string;
  value: string;
  people: Array<Person>;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <div>
      <label className="form-label">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="Elegí una persona" />
        </SelectTrigger>
        <SelectContent>
          {people.map((person) => (
            <SelectItem key={person.id} value={person.id}>
              {person.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

type PlanMode = "open" | "plan" | "propose" | "confirm";
const submitLabels: Readonly<Record<PlanMode, string>> = {
  open: "Abrir Bet",
  plan: "Guardar plan y fechas",
  propose: "Enviar propuesta a People",
  confirm: "Confirmar y abrir Bet",
};

function BetPlanForm({
  person,
  bet,
  mode,
  onSaved,
}: {
  person: Person;
  bet: Bet | undefined;
  mode: PlanMode;
  onSaved: (id: string) => void;
}): ReactElement {
  const { skills, people, viewer, talentEnabled, today, saveBet, saving } = useSkills();
  const applicable = skillsFor(person, skills);
  const [goals, setGoals] = useState<Array<BetGoal>>(
    bet?.goals ??
      applicable
        .filter((skill) => person.leaderRatings[skill.key] === "BE")
        .map((skill) => ({ skill: skill.key, objetivo: skill.ME })),
  );
  const leaders = people.filter(
    (leader) =>
      leader.id !== person.id &&
      (leader.role === "superadmin" ||
        (leader.role === "lider" &&
          talentEnabled.includes(leader.id) &&
          teamFor(leader, people).some((member) => member.id === person.id))),
  );
  const [leaderId, setLeaderId] = useState(
    bet?.leaderId ?? leaders.find((leader) => leader.name === person.leader)?.id ?? "",
  );
  const [peopleId, setPeopleId] = useState(
    mode === "confirm" ? viewer.id : (bet?.peopleId ?? viewer.id),
  );
  const [rationale, setRationale] = useState(bet?.rationale ?? "");
  const [start, setStart] = useState(bet?.start ?? today);
  const [type, setType] = useState<BetType>(bet?.type ?? "underperformance");
  const [hardGoals, setHardGoals] = useState<Array<BetHardGoal>>(bet?.hardGoals ?? []);
  const [duration, setDuration] = useState(bet?.duration ?? 90);
  const [steps, setSteps] = useState<Array<BetStep>>(bet?.steps ?? []);
  const [checkins, setCheckins] = useState<Array<string>>(bet?.checkins ?? []);
  const [agreements, setAgreements] = useState(bet?.agreements ?? "");
  const [error, setError] = useState("");
  const draft = bet?.status === "borrador";
  // A draft keeps whatever is loaded so far, gaps included; nothing is scheduled or sent.
  async function saveDraft(): Promise<boolean> {
    if (bet === undefined) {
      return false;
    }
    const problem = betDurationProblem(type, duration);
    if (problem !== "") {
      setError(problem);
      return false;
    }
    const id = await saveBet({
      kind: "draft",
      betId: bet.id,
      rationale,
      type,
      hardGoals: hardGoals.filter((goal) => goal.objetivo.trim() !== ""),
      start,
      duration,
      leaderId,
      peopleId,
      goals: goals.filter((goal) => goal.objetivo.trim() !== ""),
      steps: steps.filter((step) => step.accion.trim() !== ""),
      checkins: checkins.filter((date) => date !== "").toSorted(),
      plan: planText(steps),
      agreements,
    });
    if (id === null) {
      setError("No se guardó el borrador. Revisá los campos y tus permisos.");
      return false;
    }
    setError("");
    return true;
  }
  async function submit(): Promise<void> {
    if (mode === "propose" && rationale.trim() === "") {
      setError("Contá por qué proponés este Bet.");
      return;
    }
    if (mode !== "propose" && (leaderId === "" || peopleId === "")) {
      setError("Elegí al líder responsable y a la persona de People.");
      return;
    }
    const problem =
      betDurationProblem(type, duration) ||
      planProblem(goals, hardGoals, steps) ||
      checkinsProblem(checkins, start, duration);
    if (problem !== "") {
      setError(problem);
      return;
    }
    const base = {
      type,
      hardGoals,
      start,
      duration,
      goals,
      steps,
      checkins: checkins.toSorted(),
      plan: planText(steps),
      agreements,
    };
    const fields = { ...base, leaderId, peopleId };
    if (draft && rationale !== bet.rationale && !(await saveDraft())) {
      return;
    }
    const id = await saveBet(
      mode === "propose"
        ? { kind: "propose", personId: person.id, rationale, ...base }
        : bet === undefined
          ? { kind: "open", personId: person.id, ...fields }
          : { kind: mode === "confirm" ? "confirm" : "plan", betId: bet.id, ...fields },
    );
    if (id === null) {
      setError("No se guardó. Revisá los campos y tus permisos.");
      return;
    }
    onSaved(id);
  }
  return (
    <form
      className="bet-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {(mode === "propose" || mode === "open") && (
        <BetDocumentImport
          person={person}
          onDraft={(imported) => {
            setType(imported.type);
            setHardGoals(imported.hardGoals);
            setGoals(imported.goals);
            setSteps(imported.steps);
            setCheckins(imported.checkins);
            setAgreements(imported.agreements);
            setStart(imported.start);
            setDuration(imported.duration);
            setRationale(imported.rationale);
            setError("");
          }}
        />
      )}
      {mode === "propose" && (
        <div className="info-band">
          <strong>¿Qué tipo de Bet es?</strong>
          {betTypeOptions.map((option) => (
            <p key={option}>
              <strong>{betTypeNames[option]}:</strong> {betTypeHelp[option]}
            </p>
          ))}
          <p>People revisa tu propuesta y la confirma antes de que empiece el seguimiento.</p>
        </div>
      )}
      {mode === "confirm" && bet !== undefined && !draft && (
        <div className="info-band">
          <strong>Por qué lo propone el líder</strong>
          <p className="whitespace-pre-wrap">{bet.rationale}</p>
        </div>
      )}
      <div>
        <label className="form-label">Tipo de Bet</label>
        <Select
          value={type}
          onValueChange={(value) => {
            const next = betTypeOptions.find((option) => option === value);
            if (next !== undefined) {
              setType(next);
              if (mode !== "plan" || next === "crecimiento") {
                setDuration(betTypeDuration[next]);
              } else if (next === "underperformance") {
                setDuration(Math.min(duration, 90));
              }
            }
          }}
        >
          <SelectTrigger aria-label="Tipo de Bet">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {betTypeOptions.map((option) => (
              <SelectItem key={option} value={option}>
                {betTypeNames[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p>{betTypeHelp[type]}</p>
      </div>
      {(mode === "propose" || draft) && (
        <label className="form-label">
          ¿Por qué es un Bet?
          <Textarea
            aria-label="Por qué es un Bet"
            required={mode === "propose"}
            maxLength={10_000}
            placeholder="Qué observaste, con ejemplos concretos, y qué esperás lograr con el Bet."
            value={rationale}
            onChange={(event) => {
              setRationale(event.target.value);
            }}
          />
        </label>
      )}
      <fieldset>
        <legend>
          {type === "crecimiento" ? "Objetivos hard del nuevo rol" : "Objetivos hard del rol"}
        </legend>
        <p>Resultados medibles que el rol tiene que lograr, uno por objetivo.</p>
        {hardGoals.map((goal, index) => (
          <div className="bet-hard-goal" key={index}>
            <Textarea
              aria-label={`Objetivo del rol ${index + 1}`}
              required
              maxLength={3000}
              value={goal.objetivo}
              onChange={(event) => {
                setHardGoals(
                  hardGoals.map((item, position) =>
                    position === index ? { ...item, objetivo: event.target.value } : item,
                  ),
                );
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setHardGoals(hardGoals.filter((_, position) => position !== index));
              }}
            >
              Quitar
            </Button>
          </div>
        ))}
        {hardGoals.length < 10 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setHardGoals([...hardGoals, { objetivo: "" }]);
            }}
          >
            Agregar objetivo del rol
          </Button>
        )}
      </fieldset>
      <fieldset>
        <legend>Skills foco a trabajar y objetivos observables</legend>
        <p>
          Marcá solo los skills que el Bet tiene que trabajar: quedan como foco (below expectations)
          al inicio. Los que no marques se toman como cumplidos.
        </p>
        {applicable.map((skill) => {
          const goal = goals.find((item) => item.skill === skill.key);
          return (
            <div className="bet-goal-input" key={skill.key}>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={goal !== undefined}
                  disabled={mode === "plan"}
                  onCheckedChange={(checked) => {
                    setGoals(
                      checked === true
                        ? [...goals, { skill: skill.key, objetivo: skill.ME }]
                        : goals.filter((item) => item.skill !== skill.key),
                    );
                  }}
                />
                {skill.name}
              </label>
              {goal !== undefined && (
                <Textarea
                  aria-label={`Objetivo de ${skill.name}`}
                  required
                  maxLength={3000}
                  value={goal.objetivo}
                  onChange={(event) => {
                    setGoals(
                      goals.map((item) =>
                        item.skill === skill.key
                          ? { skill: item.skill, objetivo: event.target.value }
                          : item,
                      ),
                    );
                  }}
                />
              )}
            </div>
          );
        })}
      </fieldset>
      <fieldset>
        <legend>Plan de acción con fechas</legend>
        <p>
          Un paso por cada hito o acción, con su fecha. Ese día el líder y People reciben el
          recordatorio por Slack, además de los check-ins y la decisión.
        </p>
        {steps.map((step, index) => (
          <div className="bet-step-input" key={index}>
            <Input
              aria-label={`Fecha del paso ${index + 1}`}
              type="date"
              required
              value={step.fecha}
              onChange={(event) => {
                setSteps(
                  steps.map((item, position) =>
                    position === index ? { ...item, fecha: event.target.value } : item,
                  ),
                );
              }}
            />
            <Textarea
              aria-label={`Qué se revisa en el paso ${index + 1}`}
              required
              maxLength={3000}
              placeholder="Qué se hace o se revisa ese día"
              value={step.accion}
              onChange={(event) => {
                setSteps(
                  steps.map((item, position) =>
                    position === index ? { ...item, accion: event.target.value } : item,
                  ),
                );
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSteps(steps.filter((_, position) => position !== index));
              }}
            >
              Quitar
            </Button>
          </div>
        ))}
        {steps.length < 40 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setSteps([...steps, { fecha: "", accion: "" }]);
            }}
          >
            Agregar paso con fecha
          </Button>
        )}
      </fieldset>
      <fieldset>
        <legend>Fechas de check-in</legend>
        <p>
          {checkins.length === 0
            ? "Sin fechas propias, la plataforma agenda los check-ins cada dos semanas. Si el Bet ya tiene sus fechas, cargalas acá y se usan esas."
            : "El seguimiento se hace en estas fechas, en lugar de los check-ins automáticos cada dos semanas."}
        </p>
        {checkins.map((date, index) => (
          <div className="bet-checkin-input" key={index}>
            <Input
              aria-label={`Fecha del check-in ${index + 1}`}
              type="date"
              required
              min={start}
              value={date}
              onChange={(event) => {
                setCheckins(
                  checkins.map((item, position) =>
                    position === index ? event.target.value : item,
                  ),
                );
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setCheckins(checkins.filter((_, position) => position !== index));
              }}
            >
              Quitar
            </Button>
          </div>
        ))}
        {checkins.length < 24 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setCheckins([...checkins, ""]);
            }}
          >
            Agregar fecha de check-in
          </Button>
        )}
      </fieldset>
      <label className="form-label">
        Acuerdos
        <Textarea
          aria-label="Acuerdos del Bet"
          maxLength={10_000}
          value={agreements}
          onChange={(event) => {
            setAgreements(event.target.value);
          }}
        />
      </label>
      <div className="bet-form-grid">
        <label className="form-label">
          Fecha de inicio
          <Input
            aria-label="Fecha de inicio"
            type="date"
            required
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
            }}
          />
        </label>
        <label className="form-label">
          Duración (días)
          <Input
            aria-label="Duración en días"
            type="number"
            min={1}
            max={type === "contratacion" ? 730 : 90}
            readOnly={type === "crecimiento"}
            required
            value={duration}
            onChange={(event) => {
              setDuration(Number(event.target.value));
            }}
          />
        </label>
        {mode !== "propose" && (
          <>
            <PersonSelector
              label="Líder responsable"
              value={leaderId}
              people={leaders}
              onChange={setLeaderId}
            />
            <PersonSelector
              label="Responsable de People"
              value={peopleId}
              people={people.filter(
                (member) => member.role === "superadmin" && member.id !== person.id,
              )}
              onChange={setPeopleId}
            />
          </>
        )}
      </div>
      {error !== "" && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button type="submit" disabled={saving}>
          {mode === "propose" ? <Send size={16} /> : <Save size={16} />}
          {saving ? "Guardando…" : draft ? "Iniciar Bet" : submitLabels[mode]}
        </Button>
        {draft && (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              void saveDraft().then((saved) => {
                if (saved && bet !== undefined) {
                  onSaved(bet.id);
                }
                return saved;
              });
            }}
          >
            Guardar borrador
          </Button>
        )}
      </div>
    </form>
  );
}

export function OpenBetButton({ person }: { person: Person }): ReactElement | null {
  const { viewer, actor, bets } = useSkills();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  if (
    !viewer.admin ||
    viewer.id === person.id ||
    actor.id === person.id ||
    !person.active ||
    hasOpenBet(person.id, bets)
  ) {
    return null;
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Flag size={14} />
        Abrir Bet
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>Abrir Bet · {person.name}</DialogTitle>
            <DialogDescription>Plan confidencial de desarrollo.</DialogDescription>
          </DialogHeader>
          <BetPlanForm
            person={person}
            bet={undefined}
            mode="open"
            onSaved={(id) => {
              setOpen(false);
              void navigate({ to: "/bets/$id", params: { id } });
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EditBetPlan({ bet, person }: { bet: Bet; person: Person }): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        Editar plan y fechas
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>Plan de {person.name}</DialogTitle>
            <DialogDescription>
              Los cambios quedan en la auditoría. Descargá la agenda actualizada después de guardar.
            </DialogDescription>
          </DialogHeader>
          <BetPlanForm
            person={person}
            bet={bet}
            mode="plan"
            onSaved={() => {
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProposeBetButton({ person }: { person: Person }): ReactElement | null {
  const { viewer, actor, bets, people, talentEnabled } = useSkills();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const teamIds = teamFor(viewer, people).map((member) => member.id);
  if (!canProposeBet(viewer, actor.id, person, talentEnabled, teamIds, bets)) {
    return null;
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Flag size={14} />
        Proponer Bet
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>Proponer Bet · {person.name}</DialogTitle>
            <DialogDescription>
              Propuesta confidencial. {person.name} no la ve en ningún momento.
            </DialogDescription>
          </DialogHeader>
          <BetPlanForm
            person={person}
            bet={undefined}
            mode="propose"
            onSaved={(id) => {
              setOpen(false);
              void navigate({ to: "/bets/$id", params: { id } });
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProposalActions({ bet, person }: { bet: Bet; person: Person }): ReactElement {
  const { viewer, saveBet, saving } = useSkills();
  const [confirming, setConfirming] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const decides = canDecideProposal(viewer, bet);
  const draft = bet.status === "borrador";
  const discardLabel = draft
    ? "Descartar borrador"
    : decides
      ? "Descartar propuesta"
      : "Retirar propuesta";
  async function discard(): Promise<void> {
    const id = await saveBet({ kind: "discard", betId: bet.id, reason });
    if (id === null) {
      setError("No se guardó. Revisá el motivo y tus permisos.");
      return;
    }
    setDiscarding(false);
  }
  return (
    <>
      {decides && (
        <Button
          onClick={() => {
            setConfirming(true);
          }}
        >
          {draft ? "Revisar e iniciar Bet" : "Revisar y confirmar"}
        </Button>
      )}
      {canWithdrawProposal(viewer, bet) && (
        <Button
          variant="outline"
          onClick={() => {
            setDiscarding(true);
          }}
        >
          {discardLabel}
        </Button>
      )}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>
              {draft ? "Iniciar Bet" : "Confirmar Bet"} · {person.name}
            </DialogTitle>
            <DialogDescription>
              {draft
                ? "Completá lo que falte con el líder. Podés guardar el borrador las veces que necesites; al iniciar empieza el seguimiento con sus check-ins."
                : "Ajustá lo que haga falta. Al confirmar empieza el seguimiento con sus check-ins."}
            </DialogDescription>
          </DialogHeader>
          <BetPlanForm
            person={person}
            bet={bet}
            mode="confirm"
            onSaved={() => {
              setConfirming(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <Dialog open={discarding} onOpenChange={setDiscarding}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>
              {discardLabel} · {person.name}
            </DialogTitle>
            <DialogDescription>
              Queda en el historial con el motivo; no se abre ningún Bet.
            </DialogDescription>
          </DialogHeader>
          <form
            className="bet-form"
            onSubmit={(event) => {
              event.preventDefault();
              void discard();
            }}
          >
            <label className="form-label">
              Motivo obligatorio
              <Textarea
                aria-label="Motivo para descartar la propuesta"
                required
                maxLength={10_000}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                }}
              />
            </label>
            {error !== "" && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" variant="destructive" disabled={saving}>
              {discardLabel}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
