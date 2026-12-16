import { Suspense, useState } from "react";
import type { ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSkills } from "./context";
import { PageTitle, RatingBadge, Restricted } from "./shared";
import {
  candidate,
  cycleLeaders,
  cycleStepNames,
  cycleSteps,
  directReports,
  formatDate,
  ratingOptions,
} from "./model";
import type { Person, Rating } from "./model";
import { betTypeNames, closedOutcomeNames, hasOpenBet } from "./bets-model";
import { getReportHistory } from "./report.functions";
import {
  archivedRatings,
  betReport,
  compareCycles,
  evaluatedIds,
  idsWithRating,
  improved,
  liveRatings,
  movementsFor,
  peopleMoving,
  ratingCount,
  ratingShort,
  share,
  shareText,
  teamReport,
  transitions,
} from "./report-model";
import type { RatingCount } from "./report-model";

function createReportOptions(actorId: string, viewerId: string | null) {
  return queryOptions({
    queryKey: ["skills-report", actorId, viewerId],
    queryFn: () => getReportHistory({ data: { viewerId } }),
    // Opening a cycle archives the previous one, so the archive is read again on every visit.
    staleTime: 0,
  });
}

function RatingBar({ count, label }: { count: RatingCount; label: string }): ReactElement {
  if (count.total === 0) {
    return <span className="text-muted-foreground">Sin calificaciones</span>;
  }
  return (
    <div
      className="report-bar"
      role="img"
      aria-label={`${label}: ${ratingOptions
        .map((rating) => `${ratingShort[rating]} ${count[rating]}`)
        .join(", ")}`}
    >
      {ratingOptions.map((rating) =>
        count[rating] === 0 ? null : (
          <span key={rating} className={`report-bar-${rating}`} style={{ flexGrow: count[rating] }}>
            {shareText(share(count[rating], count.total))}
          </span>
        ),
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
  foot,
}: {
  label: string;
  value: string;
  unit?: string;
  foot: string;
}): ReactElement {
  return (
    <div className="stat">
      <div className="stat-top">{label}</div>
      <div className="stat-value">
        <strong>{value}</strong>
        {unit !== undefined && <span>{unit}</span>}
      </div>
      <p className="stat-foot">{foot}</p>
    </div>
  );
}

function ReportContent(): ReactElement {
  const { people, skills, cycles, cycle, bets, viewer, actor, viewerId } = useSkills();
  const { data: history } = useSuspenseQuery(
    createReportOptions(actor.id, viewerId === actor.id ? null : viewerId),
  );
  const [cycleId, setCycleId] = useState(cycle.id);
  const [teamId, setTeamId] = useState("all");
  const leaders = cycleLeaders(viewer, people);
  const selected = cycles.find((item) => item.id === cycleId) ?? cycle;
  const position = cycles.findIndex((item) => item.id === selected.id);
  const before = position === -1 ? undefined : cycles[position + 1];
  const live = selected.id === cycle.id;
  const current = live ? liveRatings(people) : archivedRatings(history, selected.id);
  const previous = before === undefined ? null : archivedRatings(history, before.id);
  const sharedIds = new Set(
    live
      ? people.filter((person) => person.conversation.shared).map((person) => person.id)
      : history.shared.filter((row) => row.cycleId === selected.id).map((row) => row.personId),
  );
  const team = leaders.find((leader) => leader.id === teamId);
  const scope =
    team === undefined ? people.filter((person) => person.active) : directReports(team, people);
  const ids = scope.map((person) => person.id);
  const names = new Map(people.map((person) => [person.id, person]));
  const evaluated = evaluatedIds(current, ids);
  const withFocus = idsWithRating(current, ids, "BE");
  const comparison = previous === null ? null : compareCycles(previous, current, ids);
  const movements = comparison === null ? [] : comparison.movements;
  const overall = ratingCount(current, ids);
  const finals = scope.filter((person) => person.stage === "final").length;
  const scopedBets = team === undefined ? bets : bets.filter((bet) => ids.includes(bet.personId));
  const betStats = betReport(scopedBets);
  const closings = scopedBets
    .filter((bet) => bet.status === "cerrado")
    .toSorted((a, b) => (b.closed ?? "").localeCompare(a.closed ?? ""));
  const betCandidates = scope.filter(
    (person) => candidate(person, skills) === "bet" && !hasOpenBet(person.id, bets),
  );
  const topCandidates = scope.filter((person) => candidate(person, skills) === "top");
  const rows = teamReport(leaders, people, current, previous, sharedIds);
  function personName(id: string): string {
    return names.get(id)?.name ?? "Persona sin acceso";
  }
  return (
    <>
      <PageTitle
        eyebrow="PEOPLE · MÉTRICAS"
        title="Reporting"
        description="Cómo se mueven las calificaciones ciclo a ciclo, en toda la compañía y por equipo, y cómo terminan los Bets. Solo lo ve People."
        action={
          <div className="report-filters">
            <Select value={selected.id} onValueChange={setCycleId}>
              <SelectTrigger aria-label="Ciclo del reporte">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {cycles.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={teamId} onValueChange={setTeamId}>
              <SelectTrigger aria-label="Equipo del reporte">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toda la compañía</SelectItem>
                {leaders.map((leader) => (
                  <SelectItem key={leader.id} value={leader.id}>
                    Equipo de {leader.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />
      <div className="report-stats">
        <Stat
          label="Personas evaluadas"
          value={String(evaluated.length)}
          unit={`de ${ids.length}`}
          foot={
            live
              ? `${finals} con versión final; el resto son borradores.`
              : "Tal como quedaron al cerrar el ciclo."
          }
        />
        <Stat
          label="Con skills en Below"
          value={String(withFocus.length)}
          unit={shareText(share(withFocus.length, evaluated.length))}
          foot="Personas evaluadas con al menos un skill foco."
        />
        <Stat
          label="Mejoraron"
          value={comparison === null ? "—" : String(peopleMoving(movements, true))}
          foot={
            before === undefined
              ? "Se calcula desde el segundo ciclo."
              : `Personas que subieron algún skill desde ${before.name}.`
          }
        />
        <Stat
          label="Bajaron"
          value={comparison === null ? "—" : String(peopleMoving(movements, false))}
          foot={
            before === undefined
              ? "Se calcula desde el segundo ciclo."
              : `Personas que bajaron algún skill desde ${before.name}.`
          }
        />
        <Stat
          label="Bets cerrados con éxito"
          value={shareText(betStats.successRate)}
          foot={`${betStats.succeeded} con éxito de ${betStats.succeeded + betStats.failed} con resultado.`}
        />
      </div>

      <section className="bet-section" aria-labelledby="report-moves">
        <div className="section-heading">
          <h2 id="report-moves">Movimientos entre ciclos</h2>
          {before !== undefined && (
            <p>
              {before.name} → {selected.name}
            </p>
          )}
        </div>
        {comparison === null || before === undefined ? (
          <div className="empty-state">
            {selected.name} es el primer ciclo guardado, así que todavía no hay contra qué
            compararlo. Cuando abras el próximo, acá vas a ver quién pasó de Below a Meets, de Meets
            a Below y el resto de los cambios, skill por skill.
          </div>
        ) : (
          <>
            <p className="report-note">
              {comparison.compared} personas tienen skills calificados en los dos ciclos:{" "}
              {movements.filter((movement) => improved(movement)).length} skills subieron,{" "}
              {movements.filter((movement) => !improved(movement)).length} bajaron y{" "}
              {comparison.unchanged} quedaron igual.
            </p>
            <div className="report-moves">
              {transitions.map((transition) => {
                const list = movementsFor(movements, transition);
                const up = improved(transition);
                return (
                  <div
                    className={`report-move ${up ? "report-up" : "report-down"}`}
                    key={`${transition.from}-${transition.to}`}
                  >
                    <h3>
                      {up ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                      <RatingBadge rating={transition.from} />
                      <ArrowRight size={13} />
                      <RatingBadge rating={transition.to} />
                      <span>
                        De {ratingShort[transition.from]} a {ratingShort[transition.to]}
                      </span>
                      <strong>{list.length}</strong>
                    </h3>
                    {list.length === 0 ? (
                      <p>Nadie en este grupo.</p>
                    ) : (
                      <ul>
                        {list.map((movement) => (
                          <li key={`${movement.personId}-${movement.skill}`}>
                            <Link to="/personas/$id" params={{ id: movement.personId }}>
                              {personName(movement.personId)}
                            </Link>
                            <span>
                              {skills.find((skill) => skill.key === movement.skill)?.name ??
                                movement.skill}
                              {names.get(movement.personId)?.leader === undefined ||
                              names.get(movement.personId)?.leader === ""
                                ? ""
                                : ` · Líder: ${names.get(movement.personId)?.leader ?? ""}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="bet-section" aria-labelledby="report-ratings">
        <div className="section-heading">
          <h2 id="report-ratings">Distribución de calificaciones · {selected.name}</h2>
          <p className="rating-legend">
            {ratingOptions.map((rating: Rating) => (
              <span key={rating}>
                <RatingBadge rating={rating} /> {ratingShort[rating]}
              </span>
            ))}
          </p>
        </div>
        <div className="table-section">
          <div className="table-scroll">
            <table className="people-table report-table">
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Calificaciones</th>
                  <th>Below</th>
                  <th>Meets</th>
                  <th>Exceeds</th>
                  <th>Distribución</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Todos los skills</strong>
                  </td>
                  <td>{overall.total}</td>
                  <td>{overall.BE}</td>
                  <td>{overall.ME}</td>
                  <td>{overall.EE}</td>
                  <td>
                    <RatingBar count={overall} label="Todos los skills" />
                  </td>
                </tr>
                {skills
                  .toSorted((a, b) => b.level - a.level)
                  .map((skill) => {
                    const count = ratingCount(current, ids, skill.key);
                    return (
                      <tr key={skill.key}>
                        <td>{skill.name}</td>
                        <td>{count.total}</td>
                        <td>{count.BE}</td>
                        <td>{count.ME}</td>
                        <td>{count.EE}</td>
                        <td>
                          <RatingBar count={count} label={skill.name} />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="bet-section" aria-labelledby="report-teams">
        <div className="section-heading">
          <h2 id="report-teams">Por equipo · {selected.name}</h2>
          <p>Cada líder con su equipo directo, para trabajarlo en el people review.</p>
        </div>
        <div className="table-section">
          <div className="table-scroll">
            <table className="people-table report-table">
              <thead>
                <tr>
                  <th>Líder</th>
                  <th>Personas</th>
                  <th>Evaluadas</th>
                  <th>Con skills en Below</th>
                  <th>Mejoraron</th>
                  <th>Bajaron</th>
                  <th>Devoluciones compartidas</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.leader.id} className={row.leader.id === teamId ? "report-selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="report-team-button"
                        aria-label={`Filtrar el reporte por el equipo de ${row.leader.name}`}
                        onClick={() => {
                          setTeamId(row.leader.id === teamId ? "all" : row.leader.id);
                        }}
                      >
                        <strong>{row.leader.name}</strong>
                        <span>{row.leader.area}</span>
                      </button>
                    </td>
                    <td>{row.size}</td>
                    <td>
                      {row.evaluated} · {shareText(share(row.evaluated, row.size))}
                    </td>
                    <td>
                      {row.withFocus} · {shareText(share(row.withFocus, row.evaluated))}
                    </td>
                    <td>{previous === null ? "—" : row.improved}</td>
                    <td>{previous === null ? "—" : row.declined}</td>
                    <td>
                      {row.shared} · {shareText(share(row.shared, row.size))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <div className="empty-state">Todavía no hay equipos cargados.</div>}
          </div>
        </div>
      </section>

      {live && (
        <section className="bet-section" aria-labelledby="report-funnel">
          <div className="section-heading">
            <h2 id="report-funnel">Avance del ciclo</h2>
            <p>Cuántas personas completaron cada paso.</p>
          </div>
          <ol className="report-funnel">
            {cycleStepNames.map((name, index) => {
              const done = scope.filter((person: Person) => cycleSteps(person)[index] === true).length;
              return (
                <li key={name}>
                  <span>{name}</span>
                  <div className="progress-track">
                    <progress value={done} max={Math.max(ids.length, 1)} aria-label={name} />
                  </div>
                  <strong>
                    {done} de {ids.length} · {shareText(share(done, ids.length))}
                  </strong>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {live && (
        <section className="bet-section" aria-labelledby="report-talent">
          <div className="section-heading">
            <h2 id="report-talent">Señales de talento</h2>
            <p>Según las calificaciones cargadas en este ciclo.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="Top Talent marcados"
              value={String(scope.filter((person) => person.talent === "top").length)}
              foot="Personas hoy identificadas como Top Talent."
            />
            <Stat
              label="Perfil de Top Talent"
              value={String(topCandidates.length)}
              foot="Sin skills en Below y más de la mitad en Exceeds."
            />
            <Stat
              label="Para evaluar un Bet"
              value={String(betCandidates.length)}
              foot="Dos o más skills en Below y sin Bet en curso ni propuesto."
            />
          </div>
          {betCandidates.length > 0 && (
            <p className="report-note">
              Para evaluar un Bet:{" "}
              {betCandidates.map((person, index) => (
                <span key={person.id}>
                  {index > 0 && ", "}
                  <Link to="/personas/$id" params={{ id: person.id }}>
                    {person.name}
                  </Link>
                </span>
              ))}
              .
            </p>
          )}
        </section>
      )}

      <section className="bet-section" aria-labelledby="report-bets">
        <div className="section-heading">
          <h2 id="report-bets">Bets</h2>
          <p>No dependen del ciclo: cuentan todos los Bets{team === undefined ? "" : " de este equipo"}.</p>
        </div>
        <div className="report-stats">
          <Stat
            label="Tasa de éxito"
            value={shareText(betStats.successRate)}
            foot="Cerrados con éxito sobre cerrados con resultado. Los cancelados no cuentan."
          />
          <Stat
            label="En seguimiento"
            value={String(betStats.active)}
            foot={`${betStats.extended} con extensión · ${betStats.proposed} propuestos esperando a People.`}
          />
          <Stat label="Cerrados con éxito" value={String(betStats.succeeded)} foot="Resultado: superado." />
          <Stat
            label="Cerrados sin éxito"
            value={String(betStats.failed)}
            foot={`${betStats.cancelled} cancelados · ${betStats.discarded} propuestas descartadas.`}
          />
          <Stat
            label="Duración promedio"
            value={betStats.averageDays === null ? "—" : String(betStats.averageDays)}
            {...(betStats.averageDays === null ? {} : { unit: "días" })}
            foot="Desde el inicio hasta el cierre con resultado."
          />
        </div>
        <div className="table-section">
          <div className="table-scroll">
            <table className="people-table report-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Abiertos</th>
                  <th>Con éxito</th>
                  <th>Sin éxito</th>
                  <th>Tasa de éxito</th>
                </tr>
              </thead>
              <tbody>
                {betStats.byType.map((row) => (
                  <tr key={row.type}>
                    <td>{betTypeNames[row.type]}</td>
                    <td>{row.opened}</td>
                    <td>{row.succeeded}</td>
                    <td>{row.failed}</td>
                    <td>{shareText(row.successRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <h3 className="report-subtitle">Cómo se cerró cada Bet</h3>
        {closings.length === 0 ? (
          <div className="empty-state">
            Todavía no se cerró ningún Bet. Al cerrar uno, la plataforma pide el resultado y el
            motivo, y queda listado acá.
          </div>
        ) : (
          <div className="table-section">
            <div className="table-scroll">
              <table className="people-table report-table">
                <thead>
                  <tr>
                    <th>Persona</th>
                    <th>Tipo</th>
                    <th>Resultado</th>
                    <th>Cierre</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {closings.map((bet) => (
                    <tr key={bet.id}>
                      <td>
                        <Link to="/bets/$id" params={{ id: bet.id }}>
                          {personName(bet.personId)}
                        </Link>
                      </td>
                      <td>{betTypeNames[bet.type]}</td>
                      <td>
                        <span className={`report-outcome report-outcome-${bet.outcome ?? "cancelado"}`}>
                          {bet.outcome === null ? "Cerrado" : closedOutcomeNames[bet.outcome]}
                        </span>
                      </td>
                      <td>{formatDate(bet.closed ?? "")}</td>
                      <td className="report-reason">{bet.reason ?? "Sin motivo registrado"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

export function ReportPage(): ReactElement {
  const { viewer } = useSkills();
  if (viewer.role !== "superadmin") {
    return <Restricted />;
  }
  return (
    <Suspense
      fallback={
        <p className="empty-state" role="status">
          Cargando el reporting…
        </p>
      }
    >
      <ReportContent />
    </Suspense>
  );
}
