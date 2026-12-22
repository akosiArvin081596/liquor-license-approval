import { getIP } from "better-auth/api";
import { describe, expect, it } from "vitest";

import { auth } from "@/lib/auth";

// The sign-in rate limit is keyed on the IP that getIP resolves with the app's own
// options. Addresses are from the RFC 5737 documentation ranges, all made up.
const SIGN_IN = "http://localhost:3000/api/auth/sign-in/email";
const CLIENT_A = "198.51.100.7";
const CLIENT_B = "198.51.100.8";

function clientIp(forwardedFor: string) {
  return getIP(new Request(SIGN_IN, { method: "POST", headers: { "x-forwarded-for": forwardedFor } }), auth.options);
}

describe("sign-in rate-limit bucket behind the staging reverse proxy", () => {
  it("uses the single address the proxy writes", () => {
    expect(clientIp(CLIENT_A)).toBe(CLIENT_A);
  });

  it("ignores a forged leading X-Forwarded-For entry from the client", () => {
    expect(clientIp(`203.0.113.9, ${CLIENT_A}`)).toBe(CLIENT_A);
    expect(clientIp(`203.0.113.10, 203.0.113.11, ${CLIENT_A}`)).toBe(CLIENT_A);
  });

  it("keeps different clients in different buckets even with forged entries", () => {
    expect(clientIp(`203.0.113.9, ${CLIENT_A}`)).not.toBe(clientIp(`203.0.113.9, ${CLIENT_B}`));
  });

  it("skips the reverse proxy's own loopback hop", () => {
    expect(clientIp(`${CLIENT_A}, 127.0.0.1`)).toBe(CLIENT_A);
  });
});
