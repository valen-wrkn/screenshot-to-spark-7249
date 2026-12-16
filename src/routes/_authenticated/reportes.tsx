import { createFileRoute } from "@tanstack/react-router";
import { ReportPage } from "@/features/skills/report";

export const Route = createFileRoute("/_authenticated/reportes")({
  head: () => ({
    meta: [
      { title: "Reporting · Pirámide de Skills" },
      {
        name: "description",
        content: "Métricas de People: movimientos entre ciclos, calificaciones por equipo y Bets.",
      },
      { property: "og:title", content: "Reporting · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Movimientos entre ciclos, distribución de calificaciones y resultado de los Bets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportPage,
});
