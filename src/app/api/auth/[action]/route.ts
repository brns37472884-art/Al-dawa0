import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { isDemoMode } from "@/env";
import {
  getSessionUser, jsonOk, jsonError, setSessionCookie, clearSessionCookie,
  verifyPassword, dummyPasswordVerify, hashPassword, invalidateUserTokens,
} from "@/lib/auth";
import { rateLimit, rateLimitReset, clientIp } from "@/lib/rate-limit";
import { kvSet, kvGet } from "@/lib/redis";
import { logAudit, readJson } from "@/lib/api-utils";
import { normalizePhone, isStrongPassword, isValidEmail } from "@/lib/helpers";
import {
  generateTotpSecret, verifyTotp, otpauthUri, sealSecret, openSecret,
  generateRecoveryCodes, hashRecovery, signChallenge, verifyChallenge,
} from "@/lib/totp";

/**
 * المصادقة.
 * - تسجيل المريض: بلا OTP بريد. emailVerifiedAt/phoneVerifiedAt يبقيان null (لا تحقق حقيقي).
 * - الحسابات المهنية (ADMIN/LAB/LAB_SUPERVISOR/MEDICAL_OFFICER، والطبيب عند تفعيل mfaEnabled أو وجود TOTP):
 *   TOTP بتطبيق مصادقة + رموز استرداد. بعد كلمة المرور يُصدَر رمز تحدٍّ قصير (ليس جلسة).
 */

const MFA_ROLES = new Set(["LAB", "LAB_SUPERVISOR", "MEDICAL_OFFICER", "ADMIN"]);

async function needsMfa(user: { id: string; role: string; totpEnabledAt: Date | null }): Promise<boolean> {
  if (user.totpEnabledAt) return true;
  if (MFA_ROLES.has(user.role)) return true;
  if (user.role === "DOCTOR") {
    const p = await db.doctorProfile.findUnique({ where: { userId: user.id } });
    return !!p?.mfaEnabled;
  }
  return false;
}

type U = { id: string; email: string; fullName: string; role: string; tokenVersion: number; labId: string | null };

async function finishLogin(req: NextRequest, user: U, action: string, demo: boolean) {
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await logAudit(action, { req, actorUserId: user.id, actorRole: user.role });
  const token = await setSessionCookie({ id: user.id, role: user.role, tokenVersion: user.tokenVersion, labId: user.labId });
  return jsonOk({ user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, labId: user.labId }, ...(demo ? { sessionToken: token } : {}) });
}

/** يستهلك رمز استرداد واحدًا بشكل ذري (يمنع الاستخدام المزدوج) */
async function consumeRecovery(userId: string, code: string): Promise<boolean> {
  const r = await db.totpRecoveryCode.updateMany({
    where: { userId, codeHash: hashRecovery(code), usedAt: null },
    data: { usedAt: new Date() },
  });
  return r.count === 1;
}

/** يتحقق من TOTP مع منع إعادة استخدام نفس الخطوة الزمنية */
async function checkTotp(userId: string, secret: string, code: string): Promise<boolean> {
  const step = verifyTotp(secret, code);
  if (step === null) return false;
  const key = `totp-used:${userId}:${step}`;
  if (await kvGet(key)) return false;
  await kvSet(key, "1", 120_000);
  return true;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  const ip = clientIp(req);
  const demo = isDemoMode();

  // otp-send أُلغي: لا تحقق بريد عند التسجيل
  if (action === "otp-send") return jsonError("GONE", 410);

  // ---------- register ----------
  if (action === "register") {
    if (!(await rateLimit(`register:${ip}`, 10, 60 * 60 * 1000))) return jsonError("RATE_LIMITED", 429);
    const body = await readJson(req);
    if (!body) return jsonError("MISSING_FIELDS", 400);
    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = normalizePhone(String(body.phone ?? ""));
    const password = String(body.password ?? "");
    const dobRaw = String(body.dob ?? "");
    const gender = String(body.gender ?? "");
    const gov = String(body.gov ?? "").trim().slice(0, 80) || null;
    const city = String(body.city ?? "").trim().slice(0, 80) || null;
    const emergencyContact = String(body.emergencyContact ?? "").trim().slice(0, 40) || null;
    const consents = (body.consents ?? {}) as Record<string, unknown>;

    if (!fullName || fullName.length < 3 || fullName.length > 120) return jsonError("INVALID_NAME", 400);
    if (!isValidEmail(email)) return jsonError("INVALID_EMAIL", 400);
    if (!phone) return jsonError("INVALID_PHONE", 400);
    if (!isStrongPassword(password)) return jsonError("WEAK_PASSWORD", 400);
    if (gender !== "MALE" && gender !== "FEMALE") return jsonError("INVALID_GENDER", 400);

    const dob = dobRaw ? new Date(dobRaw) : null;
    if (!dob || Number.isNaN(dob.getTime()) || dob.getTime() > Date.now() || dob.getTime() < new Date("1900-01-01").getTime()) {
      return jsonError("INVALID_DOB", 400);
    }

    for (const c of ["data", "ai", "doctor", "labShare"]) {
      if (consents[c] !== true) return jsonError("CONSENT_REQUIRED", 400);
    }

    try {
      const user = await db.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            email,
            phone,
            passwordHash: await hashPassword(password),
            fullName,
            role: "PATIENT",
            patientProfile: { create: { dateOfBirth: dob, gender, gov, city, emergencyContact } },
            subscriptions: {
              create: { planKey: "FREE", status: "ACTIVE" },
            },
          },
        });
        const map: Record<string, string> = { data: "DATA_PROCESSING", ai: "AI_ANALYSIS", doctor: "DOCTOR_SHARE", notifications: "NOTIFICATIONS", labShare: "LAB_RESULT_SHARING", research: "RESEARCH" };
        for (const [k, type] of Object.entries(map)) {
          await tx.consent.create({ data: { userId: u.id, type: type as never, granted: consents[k] === true, source: "REGISTER" } });
        }
        return u;
      });
      await logAudit("REGISTER", { req, actorUserId: user.id, actorRole: "PATIENT" });
      const token = await setSessionCookie({ id: user.id, role: user.role, tokenVersion: user.tokenVersion, labId: user.labId });
      return jsonOk({ user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role }, ...(demo ? { sessionToken: token } : {}) });
    } catch (e: unknown) {
      const err = e as { code?: string; meta?: { target?: unknown } };
      if (err?.code === "P2002") {
        const target = JSON.stringify(err.meta?.target ?? "");
        if (target.includes("email")) return jsonError("EMAIL_EXISTS", 409);
        if (target.includes("phone")) return jsonError("PHONE_EXISTS", 409);
      }
      console.error("register failed", err?.code ?? "unknown");
      return jsonError("REGISTER_FAILED", 500);
    }
  }

  // ---------- login ----------
  if (action === "login") {
    const body = await readJson(req);
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    if (!email || !password) return jsonError("MISSING_FIELDS", 400);
    if (!(await rateLimit(`login:${email}:${ip}`, 8, 10 * 60 * 1000)) || !(await rateLimit(`login-ip:${ip}`, 30, 10 * 60 * 1000))) {
      await logAudit("LOGIN_RATE_LIMITED", { req, meta: { email } });
      return jsonError("RATE_LIMITED", 429);
    }
    const user = await db.user.findUnique({ where: { email } });
    const ok = user && user.isActive ? await verifyPassword(password, user.passwordHash) : await dummyPasswordVerify(password);
    if (!user || !ok || !user.isActive) {
      await logAudit("LOGIN_FAILED", { req, meta: { email } });
      return jsonError("INVALID_CREDENTIALS", 401);
    }
    if (await needsMfa(user)) {
      const enrolled = !!user.totpEnabledAt && !!user.totpSecretEnc;
      const challenge = signChallenge(user.id, user.tokenVersion, enrolled ? "verify" : "enroll");
      await logAudit(enrolled ? "MFA_INITIATED" : "MFA_ENROLL_REQUIRED", { req, actorUserId: user.id, actorRole: user.role });
      return jsonOk({ mfaRequired: true, mfaMethod: "totp", mfaEnrollRequired: !enrolled, challenge });
    }
    return finishLogin(req, user, "LOGIN", demo);
  }

  // ---------- mfa-verify (TOTP أو رمز استرداد) ----------
  if (action === "mfa-verify") {
    const body = await readJson(req);
    const ch = verifyChallenge(String(body?.challenge ?? ""), "verify");
    const code = String(body?.code ?? "").trim();
    if (!ch || !code) return jsonError("MFA_EXPIRED", 401);
    if (!(await rateLimit(`mfa:${ch.userId}`, 5, 10 * 60 * 1000)) || !(await rateLimit(`mfa-ip:${ip}`, 30, 10 * 60 * 1000))) {
      await logAudit("MFA_LOCKED", { req, actorUserId: ch.userId });
      return jsonError("RATE_LIMITED", 429);
    }
    const user = await db.user.findUnique({ where: { id: ch.userId } });
    if (!user || !user.isActive || user.tokenVersion !== ch.tv || !user.totpSecretEnc || !user.totpEnabledAt) return jsonError("MFA_EXPIRED", 401);
    const secret = openSecret(user.totpSecretEnc);
    let ok = !!secret && /^\d{6}$/.test(code.replace(/\s/g, "")) && (await checkTotp(user.id, secret, code));
    let usedRecovery = false;
    if (!ok && !/^\d{6}$/.test(code.replace(/\s/g, ""))) {
      ok = await consumeRecovery(user.id, code);
      usedRecovery = ok;
    }
    if (!ok) {
      await logAudit("MFA_FAILED", { req, actorUserId: user.id, actorRole: user.role });
      return jsonError("MFA_INVALID", 401);
    }
    await rateLimitReset(`mfa:${user.id}`);
    return finishLogin(req, user, usedRecovery ? "LOGIN_MFA_RECOVERY" : "LOGIN_MFA", demo);
  }

  // ---------- totp-setup: يولّد سرًّا جديدًا (لا يفعّله قبل إثبات الحيازة) ----------
  if (action === "totp-setup") {
    const body = await readJson(req);
    const ch = verifyChallenge(String(body?.challenge ?? ""), "enroll");
    if (!ch) return jsonError("MFA_EXPIRED", 401);
    if (!(await rateLimit(`totp-setup:${ch.userId}`, 10, 10 * 60 * 1000))) return jsonError("RATE_LIMITED", 429);
    const user = await db.user.findUnique({ where: { id: ch.userId } });
    if (!user || !user.isActive || user.tokenVersion !== ch.tv || user.totpEnabledAt) return jsonError("MFA_EXPIRED", 401);
    const secret = generateTotpSecret();
    await db.user.update({ where: { id: user.id }, data: { totpSecretEnc: sealSecret(secret) } });
    return jsonOk({ secret, otpauthUri: otpauthUri(secret, user.email) });
  }

  // ---------- totp-enable: يثبت الحيازة، يفعّل، يعيد رموز الاسترداد مرة واحدة ----------
  if (action === "totp-enable") {
    const body = await readJson(req);
    const ch = verifyChallenge(String(body?.challenge ?? ""), "enroll");
    const code = String(body?.code ?? "").trim();
    if (!ch) return jsonError("MFA_EXPIRED", 401);
    if (!(await rateLimit(`mfa:${ch.userId}`, 5, 10 * 60 * 1000))) return jsonError("RATE_LIMITED", 429);
    const user = await db.user.findUnique({ where: { id: ch.userId } });
    if (!user || !user.isActive || user.tokenVersion !== ch.tv || user.totpEnabledAt || !user.totpSecretEnc) return jsonError("MFA_EXPIRED", 401);
    const secret = openSecret(user.totpSecretEnc);
    if (!secret || !(await checkTotp(user.id, secret, code))) return jsonError("MFA_INVALID", 401);
    const codes = generateRecoveryCodes();
    await db.$transaction([
      db.totpRecoveryCode.deleteMany({ where: { userId: user.id } }),
      db.totpRecoveryCode.createMany({ data: codes.map((c) => ({ userId: user.id, codeHash: hashRecovery(c) })) }),
      db.user.update({ where: { id: user.id }, data: { totpEnabledAt: new Date() } }),
    ]);
    await logAudit("TOTP_ENABLED", { req, actorUserId: user.id, actorRole: user.role });
    const res = await finishLogin(req, user, "LOGIN_MFA", demo);
    const data = await res.json();
    return jsonOk({ ...data, recoveryCodes: codes });
  }

  // ---------- totp-reset: مسؤول يصفّر TOTP لحساب مهني فقد جهازه ورموزه ----------
  if (action === "totp-reset") {
    const admin = await getSessionUser();
    if (!admin || admin.role !== "ADMIN") return jsonError("FORBIDDEN", 403);
    const body = await readJson(req);
    const targetId = String(body?.userId ?? "");
    if (!targetId || targetId === admin.id) return jsonError("INVALID_TARGET", 400);
    const target = await db.user.findUnique({ where: { id: targetId } });
    if (!target) return jsonError("NOT_FOUND", 404);
    await db.$transaction([
      db.totpRecoveryCode.deleteMany({ where: { userId: targetId } }),
      db.user.update({ where: { id: targetId }, data: { totpSecretEnc: null, totpEnabledAt: null, tokenVersion: { increment: 1 } } }),
    ]);
    await logAudit("TOTP_RESET", { req, actorUserId: admin.id, actorRole: admin.role, entityType: "User", entityId: targetId });
    return jsonOk({ ok: true });
  }

  // ---------- logout ----------
  if (action === "logout") {
    const user = await getSessionUser();
    if (user) {
      await invalidateUserTokens(user.id);
      await logAudit("LOGOUT", { req, actorUserId: user.id, actorRole: user.role });
    }
    await clearSessionCookie();
    return jsonOk({ ok: true });
  }

  return jsonError("UNKNOWN_ACTION", 404);
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action === "me") {
    const user = await getSessionUser();
    return jsonOk({ user });
  }
  return jsonError("UNKNOWN_ACTION", 404);
}

