import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/personas")({
  head: () => ({
    meta: [
      { title: "Personas · Pirámide de Skills" },
      {
        name: "description",
        content: "Personas, niveles y avance del ciclo de evaluación.",
      },
      { property: "og:title", content: "Personas · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Personas, niveles y avance del ciclo de evaluación.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Outlet,
});
