import { createFileRoute } from "@tanstack/react-router";
import { slackChallenge, validSlackSignature } from "@/features/skills/slack-events";

// The platform only sends notices. Slack still needs a reachable, verified events address
// for its app, so events are authenticated and acknowledged without acting on them.
export const Route = createFileRoute("/api/public/slack/events")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const challenge = slackChallenge(body);
        if (challenge !== null) {
          return Response.json({ challenge });
        }
        if (request.headers.get("x-slack-retry-num") !== null) {
          return new Response("ok");
        }
        const secret = process.env["SLACK_SIGNING_SECRET"];
        if (secret === undefined || secret === "") {
          return new Response("ok");
        }
        const valid = validSlackSignature({
          secret,
          body,
          timestamp: request.headers.get("x-slack-request-timestamp"),
          signature: request.headers.get("x-slack-signature"),
          nowSeconds: Math.floor(Date.now() / 1000),
        });
        return valid ? new Response("ok") : new Response("Invalid signature", { status: 401 });
      },
    },
  },
});
