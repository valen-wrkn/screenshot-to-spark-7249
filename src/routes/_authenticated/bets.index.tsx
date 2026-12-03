import { createFileRoute } from "@tanstack/react-router";
import { BetsPage } from "@/features/skills/bets-ui";

export const Route = createFileRoute("/_authenticated/bets/")({
  head: () => ({
    meta: [
      { title: "Bets · Pirámide de Skills" },
      {
        name: "description",
        content:
          "Candidatos, seguimiento, decisiones e historial de planes de desarrollo confidenciales.",
      },
      { property: "og:title", content: "Bets · Pirámide de Skills" },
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
