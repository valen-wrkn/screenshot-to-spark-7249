import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { TalentPage } from "@/features/skills/talent";

export const Route = createFileRoute("/_authenticated/bets")({
  head: () => ({
    meta: [
      { title: "Bets · Pirámide de Skills" },
      {
        name: "description",
        content: "Seguimiento de planes de 90 días y candidatos a acompañamiento.",
      },
      { property: "og:title", content: "Bets · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Seguimiento de planes de 90 días y candidatos a acompañamiento.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page(): ReactElement {
  return <TalentPage kind="bet" />;
}
