import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/features/skills/auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Ingreso · Workana Pirámide de Skills" },
      { name: "description", content: "Ingresá al ciclo Q4 2026 con tu email y contraseña." },
      { property: "og:title", content: "Ingreso · Workana Pirámide de Skills" },
      {
        property: "og:description",
        content: "Ingresá al ciclo Q4 2026 con tu email y contraseña.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});
