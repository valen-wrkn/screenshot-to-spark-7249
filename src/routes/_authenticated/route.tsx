import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SkillsProvider } from "@/features/skills/context";
import { AppShell } from "@/features/skills/shell";
import { snapshotOptions } from "@/features/skills/queries";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error !== null || data.user === null) {
      throw redirect({ to: "/auth" });
    }
    return { authUserId: data.user.id };
  },
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(snapshotOptions(context.authUserId, null)),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout(): ReactElement {
  const { authUserId } = Route.useRouteContext();
  return (
    <SkillsProvider userId={authUserId}>
      <AppShell>
        <Outlet />
      </AppShell>
    </SkillsProvider>
  );
}
