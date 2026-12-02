import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { PersonPage } from "@/features/skills/evaluation";
export const Route = createFileRoute("/_authenticated/personas/$id")({
  head: () => ({
    meta: [
      { title: "Ficha de persona · Pirámide de Skills" },
      {
        name: "description",
        content: "Evaluación, autoevaluación y conversación del ciclo Q4 2026.",
      },
      { property: "og:title", content: "Ficha de persona · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Evaluación, autoevaluación y conversación del ciclo Q4 2026.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});
function Page(): ReactElement {
  const { id } = Route.useParams();
  return <PersonPage id={id} />;
}
