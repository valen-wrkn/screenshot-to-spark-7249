import { createFileRoute } from "@tanstack/react-router";
import { MyEvaluation } from "@/features/skills/evaluation";

export const Route = createFileRoute("/_authenticated/mi-evaluacion")({
  head: () => ({
    meta: [
      { title: "Mi evaluación · Pirámide de Skills" },
      {
        name: "description",
        content: "Tu autoevaluación, conversación y devolución del ciclo Q4 2026.",
      },
      { property: "og:title", content: "Mi evaluación · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Tu autoevaluación, conversación y devolución del ciclo Q4 2026.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MyEvaluation,
});
