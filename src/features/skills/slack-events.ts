import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const maxAgeSeconds = 300;
const handshake = z.object({ type: z.literal("url_verification"), challenge: z.string() });

export interface SlackSignatureInput {
  readonly secret: string;
  readonly body: string;
  readonly timestamp: string | null;
  readonly signature: string | null;
  readonly nowSeconds: number;
}

export function slackSignature(secret: string, timestamp: string, body: string): string {
  return `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex")}`;
}

// Slack signs the raw body with the timestamp; stale timestamps are rejected to stop replays.
export function validSlackSignature(input: SlackSignatureInput): boolean {
  if (input.timestamp === null || input.signature === null) {
    return false;
  }
  const sent = Number(input.timestamp);
  if (!Number.isFinite(sent) || Math.abs(input.nowSeconds - sent) > maxAgeSeconds) {
    return false;
  }
  const expected = Buffer.from(slackSignature(input.secret, input.timestamp, input.body));
  const received = Buffer.from(input.signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function slackChallenge(body: string): string | null {
  try {
    const raw: unknown = JSON.parse(body);
    const parsed = handshake.safeParse(raw);
    return parsed.success ? parsed.data.challenge : null;
  } catch {
    return null;
  }
}
