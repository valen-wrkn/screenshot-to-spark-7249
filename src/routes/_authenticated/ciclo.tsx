import { createFileRoute } from "@tanstack/react-router";
import { CyclePage } from "@/features/skills/admin";

export const Route = createFileRoute("/_authenticated/ciclo")({
  head: () => ({
    meta: [
      { title: "Ciclo · Pirámide de Skills" },
      { name: "description", content: "Avance del ciclo de evaluación por líder y recordatorios." },
      { property: "og:title", content: "Ciclo · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Avance del ciclo de evaluación por líder y recordatorios.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CyclePage,
});
