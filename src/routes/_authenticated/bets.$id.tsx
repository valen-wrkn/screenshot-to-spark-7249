import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { BetDetail } from "@/features/skills/bets-ui";

export const Route = createFileRoute("/_authenticated/bets/$id")({
  head: () => ({
    meta: [
      { title: "Plan de desarrollo · Pirámide de Skills" },
      {
        name: "description",
        content:
          "Objetivos, evidencias, revisión y decisión de un plan confidencial de desarrollo.",
      },
      { property: "og:title", content: "Plan de desarrollo · Pirámide de Skills" },
      {
        property: "og:description",
        content:
          "Objetivos, evidencias, revisión y decisión de un plan confidencial de desarrollo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page(): ReactElement {
  const { id } = Route.useParams();
  return <BetDetail key={id} id={id} />;
}
