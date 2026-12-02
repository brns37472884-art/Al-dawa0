import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { emailVerificationRequired, mfaEmailRequired } from "../../src/lib/flags";

const KEYS = ["EMAIL_VERIFICATION_REQUIRED", "MFA_EMAIL_REQUIRED", "SMTP_HOST", "DEMO_MODE"];
let saved: Record<string, string | undefined> = {};
beforeEach(() => { saved = {}; for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; } });
afterEach(() => { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe("emailVerificationRequired", () => {
  it("الافتراضي: مُعطَّل", () => expect(emailVerificationRequired()).toBe(false));
  it("true / TRUE / 'true' بعلامات اقتباس", () => {
    for (const v of ["true", "TRUE", " true ", '"true"', "'true'", "1", "yes", "on"]) {
      process.env.EMAIL_VERIFICATION_REQUIRED = v;
      expect(emailVerificationRequired()).toBe(true);
    }
  });
  it("false وأي قيمة أخرى = مُعطَّل", () => {
    for (const v of ["false", "0", "no", "", "maybe"]) {
      process.env.EMAIL_VERIFICATION_REQUIRED = v;
      expect(emailVerificationRequired()).toBe(false);
    }
  });
});

describe("mfaEmailRequired", () => {
  it("بلا SMTP وبلا ضبط صريح: مُعطَّل (لا قفل على الإدارة)", () => expect(mfaEmailRequired()).toBe(false));
  it("مع SMTP_HOST: مُفعَّل تلقائيًا", () => { process.env.SMTP_HOST = "smtp.example.com"; expect(mfaEmailRequired()).toBe(true); });
  it("false الصريح يغلبه حتى مع SMTP", () => { process.env.SMTP_HOST = "smtp.example.com"; process.env.MFA_EMAIL_REQUIRED = "false"; expect(mfaEmailRequired()).toBe(false); });
  it("true الصريح يفعّله بلا SMTP", () => { process.env.MFA_EMAIL_REQUIRED = "true"; expect(mfaEmailRequired()).toBe(true); });
});
