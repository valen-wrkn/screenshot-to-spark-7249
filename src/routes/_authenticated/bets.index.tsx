import { createFileRoute } from "@tanstack/react-router";
import { BetsPage } from "@/features/skills/bets-ui";

export const Route = createFileRoute("/_authenticated/bets/")({
  head: () => ({
    meta: [
      { title: "Planes de desarrollo · Pirámide de Skills" },
      {
        name: "description",
        content:
          "Candidatos, seguimiento, decisiones e historial de planes de desarrollo confidenciales.",
      },
      { property: "og:title", content: "Planes de desarrollo · Pirámide de Skills" },
      {
        property: "og:description",
        content:
          "Candidatos, seguimiento, decisiones e historial de planes de desarrollo confidenciales.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BetsPage,
});
