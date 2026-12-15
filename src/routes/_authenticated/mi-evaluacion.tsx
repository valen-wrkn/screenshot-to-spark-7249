import { createFileRoute } from "@tanstack/react-router";
import { MyEvaluation } from "@/features/skills/evaluation";

export const Route = createFileRoute("/_authenticated/mi-evaluacion")({
  head: () => ({
    meta: [
      { title: "Mi conversación · Pirámide de Skills" },
      {
        name: "description",
        content: "Tu evaluación, conversación y devolución del ciclo.",
      },
      { property: "og:title", content: "Mi conversación · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Tu evaluación, conversación y devolución del ciclo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MyEvaluation,
});
