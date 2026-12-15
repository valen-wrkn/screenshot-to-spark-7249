import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactElement } from "react";

export const Route = createFileRoute("/_authenticated/bets")({
  head: () => ({
    meta: [
      { title: "Planes de desarrollo · Pirámide de Skills" },
      {
        name: "description",
        content: "Seguimiento de planes de 90 días y candidatos a acompañamiento.",
      },
      { property: "og:title", content: "Planes de desarrollo · Pirámide de Skills" },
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
  return <Outlet />;
}
