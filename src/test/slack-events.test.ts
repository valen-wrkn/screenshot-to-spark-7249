import { describe, expect, it } from "vitest";
import {
  slackChallenge,
  slackSignature,
  validSlackSignature,
} from "@/features/skills/slack-events";

const secret = "test-signing-secret";
const body = '{"type":"event_callback"}';
const timestamp = "1800000000";
const nowSeconds = 1_800_000_010;

describe("Slack events", () => {
  it("accepts a request signed with the signing secret", () => {
    const signature = slackSignature(secret, timestamp, body);
    expect(validSlackSignature({ secret, body, timestamp, signature, nowSeconds })).toBe(true);
  });

  it("rejects a tampered body, a wrong secret and a missing signature", () => {
    const signature = slackSignature(secret, timestamp, body);
    expect(
      validSlackSignature({ secret, body: `${body} `, timestamp, signature, nowSeconds }),
    ).toBe(false);
    expect(validSlackSignature({ secret: "other", body, timestamp, signature, nowSeconds })).toBe(
      false,
    );
    expect(validSlackSignature({ secret, body, timestamp, signature: null, nowSeconds })).toBe(
      false,
    );
  });

  it("rejects a replayed request older than five minutes", () => {
    const signature = slackSignature(secret, timestamp, body);
    expect(
      validSlackSignature({ secret, body, timestamp, signature, nowSeconds: nowSeconds + 600 }),
    ).toBe(false);
  });

  it("answers only the verification handshake", () => {
    expect(slackChallenge('{"type":"url_verification","challenge":"abc"}')).toBe("abc");
    expect(slackChallenge(body)).toBeNull();
    expect(slackChallenge("not json")).toBeNull();
  });
});
