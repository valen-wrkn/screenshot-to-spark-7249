import { createFileRoute } from "@tanstack/react-router";
import { RemindersPage } from "@/features/skills/admin";

export const Route = createFileRoute("/_authenticated/recordatorios")({
  head: () => ({
    meta: [
      { title: "Recordatorios · Pirámide de Skills" },
      { name: "description", content: "Recordatorios de las cuatro etapas del ciclo Q4 2026." },
      { property: "og:title", content: "Recordatorios · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Recordatorios de las cuatro etapas del ciclo Q4 2026.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RemindersPage,
});
