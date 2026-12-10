import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/features/skills/dashboard";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Inicio · Pirámide de Skills" },
      { name: "description", content: "Una mirada al crecimiento del equipo y al ciclo." },
      { property: "og:title", content: "Inicio · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Una mirada al crecimiento del equipo y al ciclo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});
