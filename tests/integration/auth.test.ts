import { describe, it, expect, beforeAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { hotp } from "../../src/lib/totp";

/** يعمل ضد خادم شغال (BASE_URL، الافتراضي http://localhost:8080) + PostgreSQL + Redis. بيانات اصطناعية فقط. */
const BASE = process.env.IT_BASE_URL || "http://localhost:8080";
try { process.loadEnvFile(".env"); } catch { /* env من الخارج */ }
const db = new PrismaClient();
const run = Date.now().toString(36);
const email = `it-${run}@example.test`;
const phone = "010" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const password = "Str0ng-Test-Pass!";

async function post(path: string, body: unknown, cookie?: string) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  const setCookie = res.headers.get("set-cookie")?.split(";")[0];
  return { status: res.status, json, cookie: setCookie };
}

const reg = {
  fullName: "مريض اختبار", email, phone, password, dob: "1990-05-01", gender: "MALE", gov: "سوهاج", city: "سوهاج",
  consents: { data: true, ai: true, doctor: true, labShare: true, notifications: false },
};

describe("patient registration without email OTP", () => {
  it("registers directly, leaves verification timestamps null, grants session", async () => {
    const r = await post("/api/auth/register", reg);
    expect(r.status).toBe(200);
    expect(r.cookie).toMatch(/^aldawa_session=/);
    const u = await db.user.findUniqueOrThrow({ where: { email } });
    expect(u.emailVerifiedAt).toBeNull();
    expect(u.phoneVerifiedAt).toBeNull();
    expect(u.passwordHash).not.toContain(password);
    expect(await db.consent.count({ where: { userId: u.id } })).toBe(6);
    const me = await fetch(BASE + "/api/auth/me", { headers: { cookie: r.cookie! } }).then((x) => x.json());
    expect(me.user.email).toBe(email);
  });
  it("rejects duplicate email and phone", async () => {
    expect((await post("/api/auth/register", reg)).json.error).toBe("EMAIL_EXISTS");
    expect((await post("/api/auth/register", { ...reg, email: "other-" + email })).json.error).toBe("PHONE_EXISTS");
  });
  it("requires consents and strong password", async () => {
    const e2 = "c-" + email;
    expect((await post("/api/auth/register", { ...reg, email: e2, phone: "011" + phone.slice(3), consents: {} })).json.error).toBe("CONSENT_REQUIRED");
    expect((await post("/api/auth/register", { ...reg, email: e2, phone: "011" + phone.slice(3), password: "123" })).json.error).toBe("WEAK_PASSWORD");
  });
  it("otp-send is gone", async () => {
    expect((await post("/api/auth/otp-send", { email })).status).toBe(410);
  });
  it("logs in right after registration; wrong password rejected; logout invalidates session", async () => {
    const ok = await post("/api/auth/login", { email, password });
    expect(ok.status).toBe(200);
    expect((await post("/api/auth/login", { email, password: "wrong-Pass-1" })).status).toBe(401);
    await post("/api/auth/logout", {}, ok.cookie);
    const me = await fetch(BASE + "/api/auth/me", { headers: { cookie: ok.cookie! } }).then((x) => x.json());
    expect(me.user).toBeNull();
  });
});

describe("TOTP for professional accounts", () => {
  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@test.local";
  const adminPass = process.env.ADMIN_PASSWORD ?? "Test-Admin-Pass-123!";
  let secret = "";
  let recovery: string[] = [];
  let usedStep = 0;

  beforeAll(async () => {
    // حالة نظيفة للأدمن الاختباري
    const u = await db.user.findUniqueOrThrow({ where: { email: adminEmail } });
    await db.totpRecoveryCode.deleteMany({ where: { userId: u.id } });
    await db.user.update({ where: { id: u.id }, data: { totpSecretEnc: null, totpEnabledAt: null } });
  });

  it("login without enrollment returns a challenge, never a session", async () => {
    const r = await post("/api/auth/login", { email: adminEmail, password: adminPass });
    expect(r.json.mfaRequired).toBe(true);
    expect(r.json.mfaEnrollRequired).toBe(true);
    expect(r.cookie).toBeUndefined();
    // الـ challenge ليس جلسة
    const me = await fetch(BASE + "/api/auth/me", { headers: { authorization: `Bearer ${r.json.challenge}` } }).then((x) => x.json());
    expect(me.user).toBeNull();
    secret = (await post("/api/auth/totp-setup", { challenge: r.json.challenge })).json.secret;
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    const bad = await post("/api/auth/totp-enable", { challenge: r.json.challenge, code: "000000" });
    expect(bad.status).toBe(401);
    const step = Math.floor(Date.now() / 30000);
    const good = await post("/api/auth/totp-enable", { challenge: r.json.challenge, code: hotp(secret, step) });
    expect(good.status).toBe(200);
    usedStep = step;
    expect(good.cookie).toMatch(/^aldawa_session=/);
    recovery = good.json.recoveryCodes;
    expect(recovery).toHaveLength(10);
    // لا يظهر السر ولا الرموز صريحة في قاعدة البيانات
    const u = await db.user.findUniqueOrThrow({ where: { email: adminEmail } });
    expect(u.totpSecretEnc).not.toContain(secret);
    const rows = await db.totpRecoveryCode.findMany({ where: { userId: u.id } });
    expect(rows.some((x) => recovery.includes(x.codeHash))).toBe(false);
  });

  it("enrolled login requires a valid TOTP; a used code cannot be replayed", async () => {
    const l = await post("/api/auth/login", { email: adminEmail, password: adminPass });
    expect(l.json.mfaEnrollRequired).toBe(false);
    expect((await post("/api/auth/mfa-verify", { challenge: l.json.challenge, code: "123456" })).status).toBe(401);
    // الخطوة السابقة استُهلكت أثناء التسجيل → إعادة استخدامها مرفوضة
    expect((await post("/api/auth/mfa-verify", { challenge: l.json.challenge, code: hotp(secret, usedStep) })).status).toBe(401);
    const next = await post("/api/auth/mfa-verify", { challenge: l.json.challenge, code: hotp(secret, usedStep + 1) });
    expect(next.status).toBe(200);
    expect(next.json.user.role).toBe("ADMIN");
    expect(next.cookie).toMatch(/^aldawa_session=/);
  });

  it("recovery code works once only", async () => {
    const l = await post("/api/auth/login", { email: adminEmail, password: adminPass });
    expect((await post("/api/auth/mfa-verify", { challenge: l.json.challenge, code: recovery[0] })).status).toBe(200);
    const l2 = await post("/api/auth/login", { email: adminEmail, password: adminPass });
    expect((await post("/api/auth/mfa-verify", { challenge: l2.json.challenge, code: recovery[0] })).status).toBe(401);
  });

  it("brute force on MFA is rate limited", async () => {
    const l = await post("/api/auth/login", { email: adminEmail, password: adminPass });
    const codes: number[] = [];
    for (let i = 0; i < 8; i++) codes.push((await post("/api/auth/mfa-verify", { challenge: l.json.challenge, code: "000000" })).status);
    expect(codes).toContain(429);
  });

  it("non-admin cannot reset TOTP", async () => {
    const p = await post("/api/auth/login", { email, password });
    expect((await post("/api/auth/totp-reset", { userId: "x" }, p.cookie)).status).toBe(403);
    expect((await post("/api/auth/totp-reset", { userId: "x" })).status).toBe(403);
  });
});
