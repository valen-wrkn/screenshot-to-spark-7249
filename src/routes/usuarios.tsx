import { createFileRoute } from "@tanstack/react-router";
import { UsersPage } from "@/features/skills/admin";

export const Route = createFileRoute("/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuarios · Pirámide de Skills" },
      { name: "description", content: "Roles y alcance de los usuarios de Pirámide de Skills." },
      { property: "og:title", content: "Usuarios · Pirámide de Skills" },
      {
        property: "og:description",
        content: "Roles y alcance de los usuarios de Pirámide de Skills.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: UsersPage,
});
