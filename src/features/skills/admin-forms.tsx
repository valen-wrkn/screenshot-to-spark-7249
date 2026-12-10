import { useState } from "react";
import type { ReactElement } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSkills } from "./context";
import {
  cycleStatus,
  formatDate,
  leaderChoices,
  levelNames,
  levelOptions,
  profileProblem,
  roleNames,
  roleOptions,
} from "./model";
import type { Person, ProfileUpdate } from "./model";

const noLeader = "sin-lider";

export function EditPersonButton({ person }: { person: Person }): ReactElement {
  const { people, actor, savePerson, saving } = useSkills();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProfileUpdate | null>(null);
  const [problem, setProblem] = useState("");
  const leaders = leaderChoices(person, people);
  const areas = [...new Set(people.map((other) => other.area))].toSorted((first, second) =>
    first.localeCompare(second, "es"),
  );
  const form: ProfileUpdate = draft ?? {
    job: person.job,
    area: person.area,
    leaderId: people.find((other) => other.name === person.leader)?.id ?? "",
    level: person.level,
    role: person.role,
  };
  function change(update: Partial<ProfileUpdate>): void {
    setDraft({ ...form, ...update });
    setProblem("");
  }
  async function submit(): Promise<void> {
    const found = profileProblem(person, form, people, actor.id);
    if (found !== "") {
      setProblem(found);
      return;
    }
    const saved = await savePerson(
      person.id,
      { kind: "profile", ...form, job: form.job.trim(), area: form.area.trim() },
      `Datos de ${person.name} actualizados.`,
    );
    if (saved) {
      setOpen(false);
      setDraft(null);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Editar a ${person.name}`}
        onClick={() => {
          setDraft(null);
          setProblem("");
          setOpen(true);
        }}
      >
        <Pencil size={13} />
        Editar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bet-dialog">
          <DialogHeader>
            <DialogTitle>{person.name}</DialogTitle>
            <DialogDescription>
              Cambiá su equipo, su líder y su rol. Los cambios se aplican apenas guardás.
            </DialogDescription>
          </DialogHeader>
          <form
            className="bet-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="bet-form-grid">
              <label className="form-label">
                Puesto
                <Input
                  value={form.job}
                  maxLength={120}
                  onChange={(event) => {
                    change({ job: event.target.value });
                  }}
                />
              </label>
              <label className="form-label">
                Equipo
                <Input
                  value={form.area}
                  maxLength={80}
                  list={`equipos-${person.id}`}
                  placeholder="Elegí uno o escribí un equipo nuevo"
                  onChange={(event) => {
                    change({ area: event.target.value });
                  }}
                />
                <datalist id={`equipos-${person.id}`}>
                  {areas.map((area) => (
                    <option key={area} value={area} />
                  ))}
                </datalist>
              </label>
              <div>
                <span className="form-label">Líder</span>
                <Select
                  value={form.leaderId === "" ? noLeader : form.leaderId}
                  onValueChange={(value) => {
                    change({ leaderId: value === noLeader ? "" : value });
                  }}
                >
                  <SelectTrigger aria-label="Líder">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={noLeader}>Sin líder</SelectItem>
                    {leaders.map((leader) => (
                      <SelectItem key={leader.id} value={leader.id}>
                        {leader.name} · {leader.area}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <span className="form-label">Nivel de la pirámide</span>
                <Select
                  value={String(form.level)}
                  onValueChange={(value) => {
                    const level = levelOptions.find((option) => String(option) === value);
                    if (level !== undefined) {
                      change({ level });
                    }
                  }}
                >
                  <SelectTrigger aria-label="Nivel de la pirámide">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {levelOptions.map((level) => (
                      <SelectItem key={level} value={String(level)}>
                        Nivel {level} · {levelNames[level]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <span className="form-label">Rol en la plataforma</span>
                <Select
                  value={form.role}
                  disabled={person.id === actor.id}
                  onValueChange={(value) => {
                    const role = roleOptions.find((option) => option === value);
                    if (role !== undefined) {
                      change({ role });
                    }
                  }}
                >
                  <SelectTrigger aria-label="Rol en la plataforma">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((role) => (
                      <SelectItem key={role} value={role}>
                        {roleNames[role]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p>
              Para que alguien pueda tener gente a cargo, primero dejalo con rol de líder. Un líder
              ve a su equipo directo e indirecto; un superadmin ve a toda la compañía.
            </p>
            {problem !== "" && (
              <p className="text-destructive" role="alert">
                {problem}
              </p>
            )}
            <div className="confirmation-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                Guardar cambios
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

type CycleDialog = "" | "close" | "reopen" | "open";

export function CycleControl(): ReactElement {
  const { cycle, cycles, saveCycle, saving } = useSkills();
  const [dialog, setDialog] = useState<CycleDialog>("");
  const [name, setName] = useState("");
  const previous = cycles.filter((item) => item.id !== cycle.id);
  async function confirm(): Promise<void> {
    let saved = false;
    if (dialog === "close") {
      saved = await saveCycle({ kind: "close" }, `Ciclo ${cycle.name} cerrado.`);
    } else if (dialog === "reopen") {
      saved = await saveCycle({ kind: "reopen" }, `Ciclo ${cycle.name} reabierto.`);
    } else if (dialog === "open" && name.trim() !== "") {
      saved = await saveCycle({ kind: "open", name: name.trim() }, `Ciclo ${name.trim()} abierto.`);
    }
    if (saved) {
      setDialog("");
      setName("");
    }
  }
  return (
    <section className="cycle-control">
      <div className="section-heading">
        <div>
          <h2>
            Ciclo {cycle.name} · {cycleStatus(cycle)}
          </h2>
          <p>
            {cycle.open
              ? `Abierto el ${formatDate(cycle.opened)}. Mientras está abierto se cargan evaluaciones, conversaciones y devoluciones.`
              : `Cerrado el ${formatDate(cycle.closed)}. Todo queda en solo lectura hasta que lo reabras o abras uno nuevo.`}
          </p>
        </div>
        <div className="cycle-control-actions">
          {cycle.open ? (
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                setDialog("close");
              }}
            >
              Cerrar ciclo
            </Button>
          ) : (
            <>
              {cycle.id !== "" && (
                <Button
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setDialog("reopen");
                  }}
                >
                  Reabrir {cycle.name}
                </Button>
              )}
              <Button
                disabled={saving}
                onClick={() => {
                  setDialog("open");
                }}
              >
                Abrir nuevo ciclo
              </Button>
            </>
          )}
        </div>
      </div>
      {previous.length > 0 && (
        <p className="cycle-history">
          Ciclos anteriores:{" "}
          {previous
            .map((item) => `${item.name} (${formatDate(item.opened)} – ${formatDate(item.closed)})`)
            .join(" · ")}
        </p>
      )}
      <Dialog
        open={dialog !== ""}
        onOpenChange={(next) => {
          if (!next) {
            setDialog("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "open"
                ? "Abrir un ciclo nuevo"
                : dialog === "reopen"
                  ? `¿Reabrir el ciclo ${cycle.name}?`
                  : `¿Cerrar el ciclo ${cycle.name}?`}
            </DialogTitle>
            <DialogDescription>
              {dialog === "open"
                ? `Las evaluaciones y conversaciones de ${cycle.name} se guardan en el historial y el ciclo nuevo empieza en blanco para todas las personas. Top Talent y Bets no cambian. Una vez abierto, ya no se puede volver a ${cycle.name}.`
                : dialog === "reopen"
                  ? "Los líderes van a poder volver a cargar y modificar evaluaciones, conversaciones y devoluciones."
                  : "Nadie va a poder cargar ni modificar evaluaciones, conversaciones ni devoluciones. Todo se sigue pudiendo leer y lo podés reabrir cuando quieras."}
            </DialogDescription>
          </DialogHeader>
          {dialog === "open" && (
            <label className="form-label">
              Nombre del ciclo
              <Input
                className="mt-2"
                value={name}
                maxLength={60}
                placeholder="Por ejemplo, Q1 2027"
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </label>
          )}
          <div className="confirmation-actions">
            <Button
              variant="outline"
              onClick={() => {
                setDialog("");
              }}
            >
              Cancelar
            </Button>
            <Button
              disabled={saving || (dialog === "open" && name.trim() === "")}
              onClick={() => {
                void confirm();
              }}
            >
              {dialog === "open"
                ? "Abrir ciclo"
                : dialog === "reopen"
                  ? "Reabrir ciclo"
                  : "Cerrar ciclo"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
