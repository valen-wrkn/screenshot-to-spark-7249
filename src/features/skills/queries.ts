import { queryOptions } from "@tanstack/react-query";
import { getSkillsSnapshot } from "./data.functions";

function createSnapshotOptions(userId: string, viewerId: string | null) {
  return queryOptions({
    queryKey: ["skills", userId, viewerId],
    queryFn: () => getSkillsSnapshot({ data: { viewerId } }),
    staleTime: 30_000,
  });
}

export function snapshotOptions(
  userId: string,
  viewerId: string | null,
): ReturnType<typeof createSnapshotOptions> {
  return createSnapshotOptions(userId, viewerId);
}
