import { createFileRoute } from "@tanstack/react-router";
import { PeoplePage } from "@/features/skills/people";

export const Route = createFileRoute("/_authenticated/personas/")({
  head: () => ({
    meta: [
      { title: "Personas · Pirámide de Skills" },
      {
        name: "description",
        content: "Personas, niveles y avance del ciclo de evaluación Q4 2026.",
      },
      { property: "og:title", content: "Personas · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Personas, niveles y avance del ciclo de evaluación Q4 2026.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PeoplePage,
});
