import type { ReactElement } from "react";
import { Inbox } from "lucide-react";
import { useSkills } from "./context";
import { PageTitle, Restricted } from "./shared";
import { CalibrationQueue } from "./calibration";
import { ProposalNotice } from "./bets-ui";
import { reviewInbox } from "./inbox-model";

export function InboxPage(): ReactElement {
  const { viewer, people, bets, betNoticesEnabled } = useSkills();
  if (viewer.role !== "superadmin") {
    return <Restricted />;
  }
  const pending = reviewInbox(viewer, people, bets, betNoticesEnabled);
  return (
    <>
      <PageTitle
        eyebrow="PEOPLE · REVISIONES"
        title="Bandeja de entrada"
        description="Las propuestas de Bets y las evaluaciones listas para el people review, en un solo lugar. Al resolverlas, dejan de aparecer como pendientes."
        action={<span className="cycle-pill">{pending.total} pendientes</span>}
      />
      <div className="grid gap-4 mb-7 sm:grid-cols-2">
        <div className="stat">
          <div className="stat-top">Propuestas de Bet</div>
          <div className="stat-value"><strong>{pending.proposals}</strong></div>
          <p className="stat-foot">Para revisar, ajustar y confirmar o descartar.</p>
        </div>
        <div className="stat">
          <div className="stat-top">Listas para calibrar</div>
          <div className="stat-value"><strong>{pending.calibrations}</strong></div>
          <p className="stat-foot">Marcá calibrada cada evaluación después del people review.</p>
        </div>
      </div>
      {pending.total === 0 && (
        <section className="bet-section" aria-label="Sin revisiones pendientes">
          <div className="section-heading">
            <h2><Inbox size={18} className="inline mr-2" />Tu bandeja está al día</h2>
          </div>
          <p>Cuando un líder envíe una propuesta o marque una evaluación «Listo para calibrar», aparecerá acá.</p>
        </section>
      )}
      {betNoticesEnabled && <ProposalNotice />}
      <CalibrationQueue />
    </>
  );
}