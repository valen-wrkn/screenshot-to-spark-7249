import { createFileRoute } from "@tanstack/react-router";
import { InboxPage } from "@/features/skills/inbox";

export const Route = createFileRoute("/_authenticated/bandeja")({
  head: () => ({
    meta: [
      { title: "Bandeja de entrada · Pirámide de Skills" },
      { name: "description", content: "Revisión de propuestas de Bets y calibraciones pendientes de People." },
      { property: "og:title", content: "Bandeja de entrada · Pirámide de Skills" },
      { property: "og:description", content: "Propuestas y evaluaciones listas para revisar en un solo lugar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: InboxPage,
});