import { useState } from "react";
import type { ReactElement } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Flag, Save } from "lucide-react";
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
import type { Bet, BetGoal } from "./bets-model";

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

function BetPlanForm({
  person,
  bet,
  onSaved,
}: {
  person: Person;
  bet: Bet | undefined;
  onSaved: (id: string) => void;
}): ReactElement {
  const { skills, people, viewer, talentEnabled, today, saveBet, saving } = useSkills();
  const applicable = skillsFor(person, skills).filter(
    (skill) => person.leaderRatings[skill.key] !== undefined,
  );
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
  const [peopleId, setPeopleId] = useState(bet?.peopleId ?? viewer.id);
  const [start, setStart] = useState(bet?.start ?? today);
  const [duration, setDuration] = useState(bet?.duration ?? 90);
  const [plan, setPlan] = useState(bet?.plan ?? "");
  const [agreements, setAgreements] = useState(bet?.agreements ?? "");
  const [error, setError] = useState("");
  async function submit(): Promise<void> {
    if (
      leaderId === "" ||
      peopleId === "" ||
      goals.length === 0 ||
      goals.some((goal) => goal.objetivo.trim() === "") ||
      plan.trim() === ""
    ) {
      setError("Completá skills, objetivos, plan y responsables.");
      return;
    }
    const fields = { start, duration, leaderId, peopleId, goals, plan, agreements };
    const id = await saveBet(
      bet === undefined
        ? { kind: "open", personId: person.id, ...fields }
        : { kind: "plan", betId: bet.id, ...fields },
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
      <fieldset>
        <legend>Skills y objetivos observables</legend>
        {applicable.map((skill) => {
          const goal = goals.find((item) => item.skill === skill.key);
          return (
            <div className="bet-goal-input" key={skill.key}>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={goal !== undefined}
                  disabled={bet !== undefined}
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
      <label className="form-label">
        Plan de acción
        <Textarea
          aria-label="Plan de acción"
          required
          maxLength={10_000}
          value={plan}
          onChange={(event) => {
            setPlan(event.target.value);
          }}
        />
      </label>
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
            max={730}
            required
            value={duration}
            onChange={(event) => {
              setDuration(Number(event.target.value));
            }}
          />
        </label>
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
      </div>
      {error !== "" && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="form-actions">
        <Button type="submit" disabled={saving}>
          <Save size={16} />
          {saving ? "Guardando…" : bet === undefined ? "Abrir Bet" : "Guardar plan y fechas"}
        </Button>
      </div>
    </form>
  );
}

export function OpenBetButton({ person }: { person: Person }): ReactElement | null {
  const { viewer, actor, bets } = useSkills();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  if (
    viewer.role !== "superadmin" ||
    viewer.id === person.id ||
    actor.id === person.id ||
    !person.active ||
    bets.some((bet) => bet.personId === person.id && bet.status === "seguimiento")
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
            onSaved={() => {
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
