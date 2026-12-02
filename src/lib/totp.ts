import crypto from "crypto";
import { encryptText, decryptText } from "@/lib/crypto-file";

/**
 * TOTP (RFC 6238, SHA-1, 6 أرقام، 30 ثانية) + رموز استرداد + رمز تحدٍّ قصير العمر.
 * رمز التحدي ليس جلسة: توقيعه بمفتاح مشتق منفصل ولا يقبله getSessionUser.
 */
const STEP = 30;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, "").toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("INVALID_BASE32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function hotp(secretB32: string, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", base32Decode(secretB32)).update(buf).digest();
  const off = h[h.length - 1] & 0xf;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

/** يعيد الخطوة الزمنية المطابقة (نافذة ±1) أو null. المقارنة زمنية-ثابتة. */
export function verifyTotp(secretB32: string, code: string, now = Date.now()): number | null {
  const c = String(code).replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const cur = Math.floor(now / 1000 / STEP);
  let match: number | null = null;
  for (const d of [-1, 0, 1]) {
    const exp = Buffer.from(hotp(secretB32, cur + d));
    if (crypto.timingSafeEqual(exp, Buffer.from(c))) match = cur + d;
  }
  return match;
}

export function otpauthUri(secretB32: string, account: string, issuer = "Al-Dawa"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`;
}

export const sealSecret = (s: string) => encryptText(s);
export const openSecret = (s: string) => decryptText(s);

// ---------- رموز الاسترداد ----------
export function generateRecoveryCodes(n = 10): string[] {
  return Array.from({ length: n }, () => {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

export function normalizeRecovery(code: string): string {
  return String(code).toUpperCase().replace(/[^A-F0-9]/g, "");
}

export function hashRecovery(code: string): string {
  const secret = process.env.LAB_ENC_KEY || process.env.JWT_SECRET || "";
  if (secret.length < 32) throw new Error("ENC_KEY_MISSING");
  return crypto.createHmac("sha256", `aldawa-recovery:${secret}`).update(normalizeRecovery(code)).digest("hex");
}

// ---------- رمز التحدي (بعد كلمة المرور وقبل MFA) ----------
type Purpose = "verify" | "enroll";
function chKey(): Buffer {
  const secret = process.env.JWT_SECRET || "";
  if (secret.length < 32) throw new Error("ENC_KEY_MISSING");
  return crypto.createHash("sha256").update(`aldawa-mfa-challenge:${secret}`).digest();
}

export function signChallenge(userId: string, tv: number, purpose: Purpose, ttlSec = 300): string {
  const body = Buffer.from(JSON.stringify({ u: userId, tv, p: purpose, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  const sig = crypto.createHmac("sha256", chKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyChallenge(token: string, purpose: Purpose): { userId: string; tv: number } | null {
  try {
    const [body, sig] = String(token).split(".");
    if (!body || !sig) return null;
    const exp = crypto.createHmac("sha256", chKey()).update(body).digest("base64url");
    const a = Buffer.from(sig), b = Buffer.from(exp);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (p.p !== purpose || typeof p.u !== "string" || p.exp < Math.floor(Date.now() / 1000)) return null;
    return { userId: p.u, tv: p.tv };
  } catch {
    return null;
  }
}
