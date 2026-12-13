import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";
import {
  ArrowUpRight,
  Users,
  ClipboardCheck,
  MessagesSquare,
  Star,
  Flag,
  CalendarDays,
  ArrowDown,
  Target,
  Lightbulb,
  Zap,
  Focus,
  MessageSquare,
  Compass,
  Network,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSkills } from "./context";
import { PageTitle, PeopleTable, RatingBadge } from "./shared";
import { CalibrationQueue } from "./calibration";
import { MyEvaluation } from "./evaluation";
import { BetReminders, BetTestClock, ProposalNotice } from "./bets-ui";
import {
  canSeeTalent,
  visibleTalent,
  teamFor,
  skillsFor,
  cycleSteps,
  cycleProgress,
  cycleStatus,
  levelNames,
  levelOptions,
  cycleStepNames,
  selfEvaluationEnabled,
} from "./model";
import type { Level } from "./model";

const skillIcons = {
  e2e: Target,
  la: Lightbulb,
  bfa: Zap,
  clr: Focus,
  d2d: MessageSquare,
  c2c: Compass,
  cti: Network,
};

interface Statistic {
  label: string;
  value: number;
  total: string;
  foot: string;
  icon: typeof Users;
  tone: string;
  to: "/personas" | "/ciclo" | "/top-talent" | "/bets";
}

export function Dashboard(): ReactElement {
  const { people, viewer, skills, talentEnabled, betNoticesEnabled, cycle } = useSkills();
  const [level, setLevel] = useState<Level>(3);
  if (viewer.role === "colaborador") {
    return <MyEvaluation />;
  }
  const team = teamFor(viewer, people);
  const submitted = team.filter((person) => person.submitted !== "").length;
  const evaluated = team.filter((person) => person.stage === "final").length;
  const conversations = team.filter((person) => person.conversation.saved).length;
  const top = team.filter(
    (person) => visibleTalent(viewer, person, talentEnabled) && person.talent === "top",
  ).length;
  const bets = team.filter(
    (person) => visibleTalent(viewer, person, talentEnabled) && person.talent === "bet",
  ).length;
  const talentAllowed = canSeeTalent(viewer, talentEnabled);
  const statistics = [
    {
      label: viewer.role === "lider" ? "Personas en tu equipo" : "Personas",
      value: team.length,
      total: "",
      foot: "En este ciclo",
      icon: Users,
      tone: "",
      to: "/personas",
    },
    {
      label: selfEvaluationEnabled ? "Autoevaluaciones" : "Evaluaciones del líder",
      value: selfEvaluationEnabled ? submitted : evaluated,
      total: `/ ${team.length}`,
      foot: selfEvaluationEnabled ? "Enviadas" : "Con versión final",
      icon: ClipboardCheck,
      tone: "",
      to: "/ciclo",
    },
    {
      label: "Conversaciones 1:1",
      value: conversations,
      total: `/ ${team.length}`,
      foot: "Registradas",
      icon: MessagesSquare,
      tone: "",
      to: "/ciclo",
    },
    ...(talentAllowed
      ? ([
          {
            label: "Top Talent",
            value: top,
            total: "",
            foot: "Confirmado en este ciclo",
            icon: Star,
            tone: "gold",
            to: "/top-talent",
          },
          {
            label: "Bets",
            value: bets,
            total: "",
            foot: "En seguimiento",
            icon: Flag,
            tone: "bet",
            to: "/bets",
          },
        ] satisfies Array<Statistic>)
      : []),
  ] satisfies Array<{
    label: string;
    value: number;
    total: string;
    foot: string;
    icon: typeof Users;
    tone: string;
    to: "/personas" | "/ciclo" | "/top-talent" | "/bets";
  }>;
  const applicable = skillsFor({ level }, skills);
  return (
    <>
      <PageTitle
        eyebrow={`CICLO ${cycle.name.toUpperCase()}`}
        title={`Hola, ${viewer.name.split(" ")[0]}.`}
        description={
          viewer.role === "superadmin"
            ? "Una mirada al crecimiento de todo el equipo."
            : "Una mirada al crecimiento de tu equipo."
        }
        action={
          <span className="cycle-pill">
            <CalendarDays size={14} />
            {cycle.name}
            <span className="cycle-dot" />
            {cycleStatus(cycle)}
          </span>
        }
      />
      <div className="stats-grid">
        {statistics.map((stat) => (
          <Link to={stat.to} className="stat" key={stat.label}>
            <div className="stat-top">
              <span>{stat.label}</span>
              <span className={`stat-icon ${stat.tone}`}>
                <stat.icon size={14} />
              </span>
            </div>
            <div className="stat-value">
              <strong>{stat.value}</strong>
              <span>{stat.total}</span>
            </div>
            <div className="stat-foot">{stat.foot}</div>
          </Link>
        ))}
      </div>
      <BetTestClock />
      <CalibrationQueue />
      {betNoticesEnabled && <ProposalNotice />}
      <BetReminders />
      <div className="section-heading">
        <div>
          <h2>La pirámide de skills</h2>
          <p>Lo que esperamos en cada nivel, y cómo crecemos.</p>
        </div>
        <span className="skill-count">3 niveles · 7 skills</span>
      </div>
      <section className="pyramid-section" aria-label="Pirámide de skills por nivel">
        <div className="pyramid-panel">
          <p className="section-kicker">UN MARCO COMPARTIDO</p>
          <div className="pyramid-visual">
            {levelOptions.map((item) => (
              <Button
                key={item}
                variant="pyramid"
                aria-pressed={level === item}
                aria-label={`Nivel ${item}: ${levelNames[item]}`}
                className={`pyramid-level-${item}`}
                onClick={() => {
                  setLevel(item);
                }}
              >
                <span className="pyramid-text">
                  <small>NIVEL {item}</small>
                  <strong>{levelNames[item]}</strong>
                  <small>{item === 1 ? "7" : item === 2 ? "5" : "3"} skills</small>
                </span>
              </Button>
            ))}
          </div>
          <p className="pyramid-legend">
            <ArrowDown size={12} />
            Cada nivel incorpora los skills de los niveles de abajo.
          </p>
        </div>
        <div className="skills-panel">
          <div className="skills-panel-head">
            <div>
              <p className="section-kicker">NIVEL {level}</p>
              <h3>{levelNames[level]}</h3>
              <p>
                {level === 3
                  ? "La base sobre la que construimos."
                  : "Skills propios y fundamentos compartidos."}
              </p>
            </div>
            <span className="skill-count">{applicable.length} skills</span>
          </div>
          {applicable.map((skill) => {
            const Icon = skillIcons[skill.key];
            return (
              <div className="skill-row" key={skill.key}>
                <span className="skill-row-icon">
                  <Icon size={14} />
                </span>
                <div>
                  <strong>{skill.name}</strong>
                  <p>
                    {skill.signal.slice(0, 1).toUpperCase()}
                    {skill.signal.slice(1)}
                  </p>
                </div>
                {skill.level !== level && (
                  <span className="inherited">N{skill.level} · heredado</span>
                )}
              </div>
            );
          })}
          <div className="rating-legend">
            <span>
              <RatingBadge rating="BE" />
              Por debajo
            </span>
            <span>
              <RatingBadge rating="ME" />
              Cumple
            </span>
            <span>
              <RatingBadge rating="EE" />
              Supera
            </span>
          </div>
        </div>
      </section>
      <section className="cycle-summary">
        <div className="section-heading">
          <div>
            <h2>Así viene el ciclo</h2>
            <p>Cada paso nos acerca a una mejor conversación.</p>
          </div>
          <Button variant="link" size="sm" asChild>
            <Link to="/ciclo">
              Ver detalle
              <ArrowUpRight size={13} />
            </Link>
          </Button>
        </div>
        <div className="cycle-summary-grid">
          {cycleStepNames.map((label, index) => {
            const completed = team.filter(
              (person) => cycleSteps(person)[index] === true,
            ).length;
            return (
              <div className="cycle-summary-item" key={label}>
                <div className="cycle-summary-label">
                  <span>{index + 1}</span>
                  {label}
                </div>
                <div className="cycle-summary-number">
                  <strong>
                    {completed}
                    <small> / {team.length}</small>
                  </strong>
                  <small>
                    {team.length === 0 ? 0 : Math.round((completed / team.length) * 100)}%
                  </small>
                </div>
                <div className="progress-track">
                  <progress max={Math.max(1, team.length)} value={completed} aria-label={label} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <section className="table-section">
        <div className="section-heading table-section-title">
          <div>
            <h2>Próximas conversaciones</h2>
            <p>Personas con pasos pendientes en este ciclo.</p>
          </div>
          <Button variant="link" size="sm" asChild>
            <Link to="/personas">
              Ver {viewer.role === "lider" ? "mi equipo" : "personas"}
              <ArrowUpRight size={13} />
            </Link>
          </Button>
        </div>
        <PeopleTable
          people={team
            .filter((person) => cycleProgress(person) < cycleStepNames.length && person.id !== viewer.id)
            .slice(0, 4)}
        />
      </section>
    </>
  );
}
