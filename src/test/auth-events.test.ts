import { afterEach, describe, expect, it, vi } from "vitest";
import { deferAuthTransition, hasFailedAuthLink } from "@/features/skills/auth-events";

afterEach(() => {
  vi.useRealTimers();
});

describe("Magic-link session transitions", () => {
  it("waits until the Auth callback finishes before route guards read the session", () => {
    vi.useFakeTimers();
    const transition = vi.fn((): void => {});
    deferAuthTransition("SIGNED_IN", transition);
    expect(transition).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(transition).toHaveBeenCalledTimes(1);
  });
  it("does not refetch private data for initial session or token refresh events", () => {
    vi.useFakeTimers();
    const transition = vi.fn((): void => {});
    deferAuthTransition("INITIAL_SESSION", transition);
    deferAuthTransition("TOKEN_REFRESHED", transition);
    vi.runAllTimers();
    expect(transition).not.toHaveBeenCalled();
  });
  it("recognizes expired and consumed links without treating a normal callback as an error", () => {
    expect(hasFailedAuthLink("#error=access_denied&error_code=otp_expired", "")).toBe(true);
    expect(hasFailedAuthLink("", "?error_code=otp_expired")).toBe(true);
    expect(hasFailedAuthLink("", "")).toBe(false);
  });
});
