import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { TalentPage } from "@/features/skills/talent";

export const Route = createFileRoute("/_authenticated/top-talent")({
  head: () => ({
    meta: [
      { title: "Top Talent · Pirámide de Skills" },
      {
        name: "description",
        content: "Personas confirmadas y candidatas que superan la vara del ciclo.",
      },
      { property: "og:title", content: "Top Talent · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Personas confirmadas y candidatas que superan la vara del ciclo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page(): ReactElement {
  return <TalentPage kind="top" />;
}
