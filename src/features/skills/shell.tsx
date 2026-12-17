import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  CircleHelp,
  House,
  Users,
  Star,
  Flag,
  ChartNoAxesCombined,
  Settings2,
  BellRing,
  Menu,
  X,
  ClipboardCheck,
  ChevronDown,
  ArrowUpRight,
  Inbox,
  ChartColumn,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode, ReactElement } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSkills } from "./context";
import { Avatar } from "./shared";
import { calibrationPending, canSeeTalent, cycleStatus } from "./model";
import { ChangePasswordButton, SignOutButton } from "./auth";
import { WorkanaLogo, WorkanaRing } from "./brand";
import { reviewInbox } from "./inbox-model";

const mainNav = [
  { to: "/", label: "Inicio", icon: House },
  { to: "/personas", label: "Personas", icon: Users },
  { to: "/mi-evaluacion", label: "Mi conversación", icon: ClipboardCheck },
  { to: "/top-talent", label: "Top Talent", icon: Star },
  { to: "/bets", label: "Bets", icon: Flag },
  { to: "/ciclo", label: "Ciclo", icon: ChartNoAxesCombined },
] satisfies Array<{
  to: "/" | "/personas" | "/mi-evaluacion" | "/top-talent" | "/bets" | "/ciclo";
  label: string;
  icon: typeof House;
}>;

export function AppShell({ children }: { children: ReactNode }): ReactElement {
  const {
    people,
    viewer,
    viewerId,
    setViewerId,
    talentEnabled,
    notice,
    notify,
    actor,
    choices,
    saving,
    bets,
    betNoticesEnabled,
    cycle,
  } = useSkills();
  const proposals = betNoticesEnabled ? bets.filter((bet) => bet.status === "propuesto").length : 0;
  const inbox = reviewInbox(viewer, people, bets, betNoticesEnabled);
  const calibrations = calibrationPending(viewer, people).length;
  const calibrationNotice =
    calibrations === 0
      ? ""
      : viewer.admin
        ? `Tenés ${calibrations} ${calibrations === 1 ? "evaluación lista" : "evaluaciones listas"} para calibrar en Ciclo.`
        : `People calibró ${calibrations} ${calibrations === 1 ? "evaluación" : "evaluaciones"} de tu equipo: hacé los ajustes y guardá la versión final.`;
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const talentAllowed = canSeeTalent(viewer, talentEnabled);
  const visibleNavigation = mainNav.filter((item) => {
    if (viewer.role === "colaborador") {
      return item.to === "/mi-evaluacion";
    }
    return (item.to !== "/top-talent" && item.to !== "/bets") || talentAllowed;
  });
  const currentLabel = location.pathname.startsWith("/personas/")
    ? "Ficha de persona"
    : (mainNav.find((item) => item.to === location.pathname)?.label ??
      (location.pathname === "/bandeja"
        ? "Bandeja de entrada"
        : location.pathname === "/reportes"
          ? "Reporting"
          : location.pathname === "/usuarios"
            ? "Usuarios"
            : "Recordatorios"));
  function changeViewer(id: string): void {
    setViewerId(id);
    notify("");
    const selected = choices.find((person) => person.id === id);
    void navigate({ to: selected?.role === "colaborador" ? "/mi-evaluacion" : "/" });
  }
  return (
    <div className="app-layout">
      {mobileOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => {
            setMobileOpen(false);
          }}
          role="presentation"
        />
      )}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <Link to="/" className="brand" aria-label="Workana · Pirámide de Skills">
          <WorkanaLogo inverse className="brand-logo" />
          <span className="brand-product">Pirámide de Skills</span>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="mobile-close"
          aria-label="Cerrar menú"
          onClick={() => {
            setMobileOpen(false);
          }}
        >
          <X />
        </Button>
        <div className="sidebar-cycle">
          <span className="cycle-dot" />
          <span>Ciclo {cycle.name}</span>
          <span className="cycle-open">{cycleStatus(cycle)}</span>
        </div>
        <p className="nav-caption">EVALUACIÓN</p>
        <nav aria-label="Navegación principal">
          {visibleNavigation.map((item) => (
            <Button
              key={item.to}
              variant="nav"
              className={
                location.pathname === item.to ||
                (item.to === "/personas" && location.pathname.startsWith("/personas/"))
                  ? "nav-active"
                  : ""
              }
              asChild
            >
              <Link
                to={item.to}
                onClick={() => {
                  setMobileOpen(false);
                }}
              >
                <item.icon size={18} />
                <span>
                  {item.to === "/personas" && viewer.role === "lider" ? "Mi equipo" : item.label}
                </span>
                {item.to === "/personas" && (
                  <span className="nav-count">
                    {viewer.role === "superadmin"
                      ? people.filter((person) => person.active).length
                      : ""}
                  </span>
                )}
              </Link>
            </Button>
          ))}
        </nav>
        {viewer.admin && (
          <>
            <p className="nav-caption admin-caption">ADMINISTRACIÓN</p>
            <nav aria-label="Administración">
              <Button
                variant="nav"
                className={location.pathname === "/bandeja" ? "nav-active" : ""}
                asChild
              >
                <Link to="/bandeja">
                  <Inbox size={18} />
                  Bandeja de entrada
                  <span className="nav-count">{inbox.total}</span>
                </Link>
              </Button>
              <Button
                variant="nav"
                className={location.pathname === "/reportes" ? "nav-active" : ""}
                asChild
              >
                <Link to="/reportes">
                  <ChartColumn size={18} />
                  Reporting
                </Link>
              </Button>
              <Button
                variant="nav"
                className={location.pathname === "/usuarios" ? "nav-active" : ""}
                asChild
              >
                <Link to="/usuarios">
                  <Settings2 size={18} />
                  Usuarios
                </Link>
              </Button>
              <Button
                variant="nav"
                className={location.pathname === "/recordatorios" ? "nav-active" : ""}
                asChild
              >
                <Link to="/recordatorios">
                  <BellRing size={18} />
                  Recordatorios
                </Link>
              </Button>
            </nav>
          </>
        )}
        <div className="sidebar-bottom">
          <div className="sidebar-cycle-info">
            <span className="tiny-pyramid">
              <WorkanaRing />
            </span>
            <div>
              <strong>El crecimiento es compartido.</strong>
              <span>Una conversación a la vez.</span>
            </div>
          </div>
          <div className="sidebar-profile">
            <Avatar person={viewer} />
            <div>
              <strong>{viewer.name}</strong>
              <span>
                {viewer.admin
                  ? "Superadmin"
                  : viewer.role === "superadmin"
                    ? "Vista completa"
                    : viewer.role === "lider"
                      ? "Líder"
                      : "Colaborador"}
              </span>
            </div>
            <ChevronDown size={15} />
          </div>
        </div>
      </aside>
      <div className="main-layout">
        <header className="topbar">
          <div className="breadcrumbs">
            <Button
              className="mobile-menu"
              variant="ghost"
              size="icon"
              aria-label="Abrir menú"
              onClick={() => {
                setMobileOpen(true);
              }}
            >
              <Menu />
            </Button>
            <span>Evaluación de desempeño</span>
            <ChevronRight size={14} />
            <strong>
              {currentLabel === "Personas" && viewer.role === "lider" ? "Mi equipo" : currentLabel}
            </strong>
          </div>
          <div className="topbar-right">
            <SignOutButton />
            <ChangePasswordButton />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ver avisos del ciclo"
              title="Avisos del ciclo"
              onClick={() => {
                if (viewer.admin) {
                  void navigate({ to: "/bandeja" });
                  return;
                }
                notify(
                  proposals === 0 && calibrations === 0
                    ? `Ciclo ${cycle.name} · ${cycleStatus(cycle).toLowerCase()}. No tenés avisos pendientes.`
                    : [
                        calibrationNotice,
                        proposals === 0
                          ? ""
                          : `Tenés ${proposals} ${proposals === 1 ? "propuesta de Bet" : "propuestas de Bet"} para revisar en Bets.`,
                      ]
                        .filter((part) => part !== "")
                        .join(" "),
                );
              }}
            >
              <Bell size={18} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Información del ciclo"
              title="Información del ciclo"
              onClick={() => {
                setHelpOpen(!helpOpen);
              }}
            >
              <CircleHelp size={18} />
            </Button>
            <span className="topbar-avatar">
              {viewer.name
                .split(" ")
                .map((part) => part.slice(0, 1))
                .join("")}
            </span>
          </div>
        </header>
        {actor.admin && (
          <div className="view-as">
            <span>
              <span className="simulation-dot" />
              {viewerId === actor.id
                ? "Vista de superadmin"
                : `Vista de ${viewer.role === "lider" ? "líder" : viewer.role === "colaborador" ? "colaborador" : "superadmin"}`}
            </span>
            <div>
              <label id="view-as-label">Ver como…</label>
              <Select value={viewerId} onValueChange={changeViewer} disabled={saving}>
                <SelectTrigger className="view-select" aria-labelledby="view-as-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {choices
                    .filter((person) => person.active)
                    .map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {viewerId !== actor.id && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    changeViewer(actor.id);
                  }}
                >
                  Volver a {actor.name.split(" ")[0]} <ArrowUpRight />
                </Button>
              )}
            </div>
          </div>
        )}
        {notice !== "" && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar aviso"
              onClick={() => {
                notify("");
              }}
            >
              <X />
            </Button>
          </div>
        )}
        {!cycle.open && (
          <div className="notice" role="status">
            <span>
              El ciclo {cycle.name} está cerrado: las evaluaciones, conversaciones y devoluciones
              quedan en solo lectura.
            </span>
          </div>
        )}
        {helpOpen && (
          <div className="notice">
            <span>{cycle.name} · Ciclo de evaluación de desempeño · People & Culture</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar información"
              onClick={() => {
                setHelpOpen(false);
              }}
            >
              <X />
            </Button>
          </div>
        )}
        <main className="page-content">{children}</main>
        <footer className="app-footer">
          <span>Workana · Pirámide de Skills</span>
          <span>{cycle.name} · People & Culture</span>
        </footer>
      </div>
    </div>
  );
}
