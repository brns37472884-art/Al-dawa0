import { describe, it, expect, beforeAll } from "vitest";
import { base32Encode, hotp, verifyTotp, generateRecoveryCodes, hashRecovery, signChallenge, verifyChallenge } from "@/lib/totp";

beforeAll(() => { process.env.JWT_SECRET = "unit-test-secret-0123456789-0123456789"; });

// RFC 4226 Appendix D (secret "12345678901234567890")
const SECRET = base32Encode(Buffer.from("12345678901234567890"));
describe("HOTP/TOTP", () => {
  it("matches RFC 4226 vectors", () => {
    expect(["755224", "287082", "359152", "969429"]).toEqual([0, 1, 2, 3].map((c) => hotp(SECRET, c)));
  });
  it("matches RFC 6238 vector at T=59 (last 6 digits of 94287082)", () => {
    expect(verifyTotp(SECRET, "287082", 59_000)).toBe(1);
  });
  it("accepts ±1 step, rejects ±2 and garbage", () => {
    const t = 1_700_000_000_000;
    const step = Math.floor(t / 30000);
    expect(verifyTotp(SECRET, hotp(SECRET, step - 1), t)).toBe(step - 1);
    expect(verifyTotp(SECRET, hotp(SECRET, step - 2), t)).toBeNull();
    expect(verifyTotp(SECRET, "abc", t)).toBeNull();
  });
});

describe("recovery codes", () => {
  it("are unique, hashed, normalised", () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(hashRecovery(codes[0])).toBe(hashRecovery(codes[0].toLowerCase().replace("-", " ")));
    expect(hashRecovery(codes[0])).not.toContain(codes[0]);
  });
});

describe("challenge token", () => {
  it("round-trips, binds purpose and rejects tampering/expiry", () => {
    const t = signChallenge("u1", 3, "verify");
    expect(verifyChallenge(t, "verify")).toEqual({ userId: "u1", tv: 3 });
    expect(verifyChallenge(t, "enroll")).toBeNull();
    expect(verifyChallenge(t.slice(0, -2) + "xx", "verify")).toBeNull();
    expect(verifyChallenge(signChallenge("u1", 3, "verify", -1), "verify")).toBeNull();
  });
});
