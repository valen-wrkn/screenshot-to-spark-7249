import { useState } from "react";
import type { ReactElement } from "react";
import {
  BellRing,
  Send,
  Check,
  ClipboardCheck,
  CalendarDays,
  MessagesSquare,
  ListChecks,
  ChartNoAxesCombined,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useSkills } from "./context";
import {
  cycleStatus,
  cycleLeaders,
  cycleStepNames,
  directReports,
  roleNames,
  stepBreakdown,
  selfEvaluationEnabled,
  teamFor,
} from "./model";
import { CalibrationQueue } from "./calibration";
import { CycleDetail } from "./cycle-detail";
import { CycleControl, EditPersonButton } from "./admin-forms";
import { Avatar, PageTitle, Restricted } from "./shared";

export function CyclePage(): ReactElement {
  const { viewer, people, notify, cycle } = useSkills();
  const [detail, setDetail] = useState<{ leaderId: string; step: number } | null>(null);
  if (viewer.role === "colaborador") {
    return <Restricted />;
  }
  const leaders = cycleLeaders(viewer, people);
  const detailLeader =
    detail === null ? undefined : leaders.find((leader) => leader.id === detail.leaderId);
  return (
    <>
      <PageTitle
        eyebrow="SEGUIMIENTO DEL CICLO"
        title="Cada paso cuenta"
        description="El avance de cada líder con su equipo directo. Tocá un paso para ver quiénes lo completaron."
        action={
          <span className="cycle-pill">
            {cycle.name} · {cycleStatus(cycle)}
          </span>
        }
      />
      {viewer.role === "superadmin" && <CycleControl />}
      <CalibrationQueue />
      <div className="table-section">
        <div className="table-scroll">
          <table className="people-table cycle-table">
            <thead>
              <tr>
                <th>Líder / alcance</th>
                {cycleStepNames.map((name) => (
                  <th key={name}>{name}</th>
                ))}
                <th>Recordatorio</th>
              </tr>
            </thead>
            <tbody>
              {leaders.map((leader) => {
                const team = directReports(leader, people);
                return (
                  <tr key={leader.id}>
                    <td>
                      <div className="person-cell">
                        <Avatar person={leader} />
                        <div>
                          <strong>{leader.name}</strong>
                          <span>
                            {team.length === 1 ? "1 persona" : `${team.length} personas`} a cargo ·{" "}
                            {leader.area}
                          </span>
                        </div>
                      </div>
                    </td>
                    {cycleStepNames.map((name, step) => {
                      const complete = stepBreakdown(team, step).done.length;
                      return (
                        <td key={name}>
                          <button
                            type="button"
                            className="cycle-cell"
                            aria-label={`${name} del equipo de ${leader.name}: ${complete} de ${team.length}. Ver detalle`}
                            onClick={() => {
                              setDetail({ leaderId: leader.id, step });
                            }}
                          >
                            <span>
                              {complete} de {team.length}
                            </span>
                            <div className="progress-track">
                              <progress
                                max={Math.max(1, team.length)}
                                value={complete}
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        </td>
                      );
                    })}
                    <td>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          notify(
                            `Recordatorio por Slack simulado para ${leader.name}: revisá los pasos pendientes de tu equipo en ${cycle.name}.`,
                          );
                        }}
                      >
                        <Send size={13} />
                        Recordar por Slack
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {leaders.length === 0 && (
            <div className="empty-state">Todavía no hay equipos con personas a cargo.</div>
          )}
        </div>
      </div>
      {detailLeader !== undefined && detail !== null && (
        <CycleDetail
          leader={detailLeader}
          team={directReports(detailLeader, people)}
          step={detail.step}
          onClose={() => {
            setDetail(null);
          }}
        />
      )}
      <div className="info-band">
        <strong>Los momentos del ciclo</strong>
        <p>{cycleStepNames.join(" · ")}</p>
      </div>
    </>
  );
}

export function UsersPage(): ReactElement {
  const { viewer, people, talentEnabled, toggleTalent, saving } = useSkills();
  if (viewer.role !== "superadmin") {
    return <Restricted />;
  }
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRACIÓN"
        title="Usuarios"
        description="Equipos, líderes, roles y acceso a la información de talento."
      />
      <div className="table-section">
        <div className="table-scroll">
          <table className="people-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Equipo y líder</th>
                <th>Rol en la plataforma</th>
                <th>Alcance</th>
                <th>Ve Top Talent y Bets</th>
                <th>Cambios</th>
              </tr>
            </thead>
            <tbody>
              {people
                .filter((person) => person.active)
                .map((person) => (
                  <tr key={person.id}>
                    <td>
                      <div className="person-cell">
                        <Avatar person={person} />
                        <div>
                          <strong>{person.name}</strong>
                          <span>{person.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="person-cell">
                        <div>
                          <strong>{person.area}</strong>
                          <span>
                            {person.leader === "" ? "Sin líder" : `Líder: ${person.leader}`}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="level-label">{roleNames[person.role]}</span>
                    </td>
                    <td>
                      {person.role === "superadmin"
                        ? "Toda la compañía"
                        : person.role === "lider"
                          ? `Equipo directo e indirecto · ${teamFor(person, people).length} personas`
                          : "Solo su evaluación"}
                    </td>
                    <td>
                      {person.role === "lider" ? (
                        <Switch
                          aria-label={`${person.name} ve Top Talent y Bets`}
                          checked={talentEnabled.includes(person.id)}
                          disabled={saving}
                          onCheckedChange={() => {
                            toggleTalent(person.id);
                          }}
                        />
                      ) : person.role === "superadmin" ? (
                        <span className="status-label">
                          <Check size={13} />
                          Habilitado
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Sin acceso</span>
                      )}
                    </td>
                    <td>
                      <EditPersonButton person={person} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

const allReminders = [
  {
    id: "self",
    title: "Autoevaluación pendiente",
    cadence: "A colaboradores · Semanal",
    icon: ClipboardCheck,
    message:
      "Hola, {nombre}. Tu autoevaluación del ciclo {ciclo} está pendiente. Tomate un momento para completar tus skills y sumar ejemplos concretos.",
  },
  {
    id: "leader",
    title: "Evaluación del líder pendiente",
    cadence: "A líderes · Semanal",
    icon: ListChecks,
    message:
      "Hola, {nombre}. Hay evaluaciones de tu equipo pendientes en el ciclo {ciclo}. Revisá sus skills y completá tu mirada.",
  },
  {
    id: "meeting",
    title: "Agendar conversación 1:1",
    cadence: "A líderes · Después de la evaluación",
    icon: CalendarDays,
    message:
      "Hola, {nombre}. Ya podés coordinar las conversaciones 1:1 de tu equipo. Acordá una fecha y reservá un espacio para conversar.",
  },
  {
    id: "share",
    title: "Devolución sin compartir",
    cadence: "A líderes · Después de guardar la conversación",
    icon: MessagesSquare,
    message:
      "Hola, {nombre}. Tenés una conversación registrada con la devolución pendiente. Revisá los acuerdos y compartila con la persona.",
  },
  {
    id: "checkin",
    title: "Check-in del plan",
    cadence: "A responsables del plan · Cada dos semanas",
    icon: BellRing,
    message:
      "Hola, {nombre}. Es momento de revisar los acuerdos de tu plan de desarrollo. ¿Cómo viene el avance? Coordiná el próximo check-in.",
  },
  {
    id: "summary",
    title: "Resumen semanal",
    cadence: "A superadmin y líderes · Viernes",
    icon: ChartNoAxesCombined,
    message:
      "Hola, {nombre}. Tu resumen del ciclo {ciclo} está listo: revisá las evaluaciones y conversaciones pendientes de tu equipo.",
  },
];

const reminderDefinitions = allReminders.filter(
  (reminder) => selfEvaluationEnabled || reminder.id !== "self",
);

export function RemindersPage(): ReactElement {
  const { viewer, notify, cycle } = useSkills();
  const [enabled, setEnabled] = useState(reminderDefinitions.map((reminder) => reminder.id));
  const [preview, setPreview] = useState(reminderDefinitions[0]?.id ?? "");
  if (viewer.role !== "superadmin") {
    return <Restricted />;
  }
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRACIÓN"
        title="Recordatorios"
        description="El mensaje justo, para que el ciclo siga avanzando."
        action={
          <span className="slack-status">
            <span className="simulation-dot" />
            Slack · Simulado
          </span>
        }
      />
      <div className="reminders-list">
        {reminderDefinitions.map((reminder) => (
          <section className="reminder-row" key={reminder.id}>
            <reminder.icon size={32} className="reminder-icon" />
            <div>
              <h3>{reminder.title}</h3>
              <p>{reminder.cadence}</p>
              <Button
                variant="link"
                size="sm"
                className="px-0 mt-2"
                onClick={() => {
                  setPreview(preview === reminder.id ? "" : reminder.id);
                }}
              >
                {preview === reminder.id ? "Ocultar mensaje" : "Ver mensaje de Slack"}
              </Button>
              {preview === reminder.id && (
                <div className="slack-preview">
                  <strong>Pirámide de Skills · {cycle.name}</strong>
                  <p>
                    {reminder.message.replace("{nombre}", "Ana").replace("{ciclo}", cycle.name)}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    disabled={!enabled.includes(reminder.id)}
                    onClick={() => {
                      notify(`Mensaje de prueba simulado: ${reminder.title}. No se envió a Slack.`);
                    }}
                  >
                    <Send size={12} />
                    Enviar prueba
                  </Button>
                </div>
              )}
            </div>
            <Switch
              checked={enabled.includes(reminder.id)}
              aria-label={`Activar ${reminder.title}`}
              onCheckedChange={(checked) => {
                setEnabled((current) =>
                  checked ? [...current, reminder.id] : current.filter((id) => id !== reminder.id),
                );
              }}
            />
          </section>
        ))}
      </div>
    </>
  );
}
